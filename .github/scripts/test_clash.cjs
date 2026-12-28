// No real subscription, credentials or network requests.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.join(__dirname, "../../clash", file), "utf8");
const script = read("override.js");
const enhanced = read("override-stun.js");
const settings = { ...JSON.parse(read("settings.json")), WEBRTC_STUN_GUARD: false };
const template = read("template.js");
const group = (name, ...proxies) => ({ name, type: "select", proxies });
const sample = {
  ipv6: true, dns: { enable: false, ipv6: false }, tun: { enable: false },
  proxies: [{ name: "Demo", type: "socks5" }],
  "proxy-groups": [
    group("Proxy", "Demo"), group("Media", "Demo"), group("油管", "Demo"),
    group("Local", "DIRECT"), group("Block", "REJECT")
  ],
  "rule-providers": { sites: { type: "inline", behavior: "domain", payload: ["example.org"] } },
  "sub-rules": { child: ["DOMAIN,example.org,油管", "MATCH,Media"] },
  rules: [
    "SUB-RULE,(NETWORK,tcp),child", "RULE-SET,sites,Media",
    "DOMAIN,local.example,Local", "DOMAIN,ad.example,Block",
    "IP-CIDR,192.0.2.0/24,Media,no-resolve", "MATCH,DIRECT"
  ]
};

function run(code, input, flags = {}) {
  const before = JSON.stringify(input);
  const out = vm.runInNewContext(code + "\nmain(input)", { input, ...flags }, { timeout: 3000 });
  assert.equal(JSON.stringify(input), before);
  assert.deepEqual(out.proxies, input.proxies);
  return JSON.parse(JSON.stringify(out));
}

// Compare the actual artifact against the template evaluated with the selected settings.
const compatible = run(script, sample);
assert.deepEqual(compatible, run(template, sample, settings));
const hosts = [
  { __hakoScriptConfig: "{}", __hakoScriptProfileName: "test" },
  { __clashScriptConfig: "{}", __clashScriptProfileName: "" }
];
for (const host of hosts) {
  assert.deepEqual(run(script, sample, host), compatible);
  assert.deepEqual(run(enhanced, sample, host),
    run(template, sample, { ...settings, WEBRTC_STUN_GUARD: true, ...host }));
}
// With absent, mixed or incomplete host bindings, never send PROTOCOL to a generic Mihomo client.
for (const host of [{}, { __clashScriptConfig: "{}" }, { __hakoScriptProfileName: "" },
                    { __clashScriptConfig: "{}", __hakoScriptProfileName: "test" }]) {
  assert.deepEqual(run(enhanced, sample, host), compatible);
}
const nativeApps = ["WeChat", "WeChatHelper", "DingTalk", "DingMeeting", "DingMeetingBuddy",
  "TencentMeeting", "WemeetLauncher"];
const bool = [true, false];
let count = 0;
for (const keepRules of bool) for (const keepGroups of bool) for (const follow of bool)
for (const ads of bool) for (const custom of bool) for (const ipv6 of [true, false, null]) {
  const flags = {
    ...settings, KEEP_SUBSCRIPTION_RULES: keepRules, KEEP_SUBSCRIPTION_GROUPS: keepGroups,
    FOLLOW_SUBSCRIPTION_MATCH: follow, ENABLE_AD_BLOCK: ads,
    ENABLE_CUSTOM_RULES: custom, ENABLE_IPV6: ipv6
  };
  const out = run(template, sample, flags);
  const guarded = run(template, sample, { ...flags, WEBRTC_STUN_GUARD: true, ...hosts[count % 2] });
  const protocol = guarded.rules.filter(r => r.includes("PROTOCOL,STUN"));
  assert.equal(protocol.length, custom ? 3 : 0);
  if (custom) {
    const [direct, proxy, reject] = protocol;
    assert(direct.endsWith(",DIRECT") && direct.includes("RULE-SET,cv_route_webrtc-lan,no-resolve"));
    for (const app of nativeApps) assert(direct.includes("(PROCESS-NAME," + app + ")"));
    assert(!direct.includes("WeChatAppEx"));
    assert(proxy.endsWith(",🌐 国外网站"));
    assert.equal(reject, proxy.replace(/,[^,]+$/, ",REJECT"));
    const first = guarded.rules.indexOf(direct);
    assert.deepEqual(guarded.rules.slice(first, first + 3), protocol);
    assert(first + 2 < guarded.rules.indexOf("RULE-SET,cv_route_priority-webrtc-cn,DIRECT"));
  }
  // Changing the variant must preserve every other rule, group, provider and profile field.
  guarded.rules = guarded.rules.map(rule => rule.replace(",(PROTOCOL,STUN)", ""));
  assert.deepEqual(guarded, out);
  const groups = out["proxy-groups"];
  const sets = out["rule-providers"];
  const main = groups[0].name;
  assert.equal(out.ipv6, ipv6 ?? true);
  assert.deepEqual(out.dns, { enable: false, ipv6: ipv6 ?? false });
  assert.deepEqual(out.tun, sample.tun);
  assert.equal(groups.some(g => g.name === "Media"), keepGroups);
  assert.equal(Boolean(sets.sites), keepRules);
  assert.equal(Boolean(sets.cv_route_ads), ads);
  assert.equal(Boolean(sets["cv_route_priority-ads"]), ads);
  assert.equal(Boolean(sets["cv_route_priority-exclude-ads"]), ads);
  assert.equal(Boolean(sets["cv_route_priority-direct"]), custom);
  assert.equal(Boolean(sets["cv_route_priority-webrtc-cn"]), custom);
  const rtc = out.rules.findIndex(r => r.startsWith("OR,((DST-PORT,3478-3481/5349/19302-19309)"));
  assert.equal(rtc >= 0, custom);
  assert.equal(Boolean(sets["cv_route_cn-ip"]), custom);
  const serviceIndex = out.rules.findIndex(r => r.endsWith(",cv_services"));
  const serviceRules = out["sub-rules"].cv_services;
  assert(serviceIndex >= 0 && !out.rules[serviceIndex].includes("cv_route_cn-domain"));
  const pos = key => out.rules.indexOf("RULE-SET,cv_route_" + key + ",DIRECT");
  for (const suffix of ["google.cn", "googleapis.cn", "gstatic.cn"]) {
    const condition = "DOMAIN-SUFFIX," + suffix;
    assert(out.rules[serviceIndex].includes(condition + ")"));
    assert(serviceRules.includes(condition + ",🔎 Google"));
  }
  if (custom) {
    const local = pos("private-domain");
    const adIndex = out.rules.findIndex(r => r.includes("cv_route_ads"));
    assert(local > 0 && (!ads || (adIndex > 0 && adIndex < local)));
    const apps = pos("priority-webrtc-cn");
    assert((!ads || adIndex < rtc) && rtc < local && local < serviceIndex);
    assert(serviceIndex < apps && apps < pos("apple"));
    assert(out.rules[rtc - 1].includes("RULE-SET,cv_route_webrtc-lan,no-resolve"));
    assert(out.rules[rtc - 1].includes("(PROCESS-NAME,TencentMeeting)"));
    assert(!out.rules[rtc - 1].includes("WeChatAppEx"));
    assert(out.rules[rtc - 1].endsWith(",DIRECT"));
    assert(out.rules[rtc].includes("(stun|turn)") && out.rules[rtc].endsWith(",🌐 国外网站"));
    assert.equal(out.rules[rtc + 1], out.rules[rtc].replace(/,[^,]+$/, ",REJECT"));
    for (const suffix of ["kimi.ai", "moonshot.ai", "qwen.ai", "qwenlm.ai", "minimax.io", "deepseek.com", "qoder.com"]) {
      const i = out.rules.indexOf("DOMAIN-SUFFIX," + suffix + ",DIRECT");
      assert(local < i && i < serviceIndex);
    }
    const foreign = out.rules.findIndex(r => r.startsWith("RULE-SET,cv_route_foreign,"));
    assert(serviceIndex < pos("apple") && pos("apple") < pos("microsoft"));
    const cnIP = out.rules.indexOf("AND,((NOT,((DOMAIN-REGEX,.))),(RULE-SET,cv_route_cn-ip,no-resolve)),DIRECT");
    assert(pos("microsoft") < pos("cn-domain") && pos("cn-domain") < foreign && foreign < cnIP);
    assert.equal(pos("cn-ip"), -1);
  } else {
    assert(!out.rules.includes("DOMAIN-SUFFIX,kimi.ai,DIRECT"));
    assert(!sets["cv_route_private-domain"]);
  }
  assert.equal(Boolean(out["sub-rules"].child), keepRules);
  assert.equal(out.rules.includes("SUB-RULE,(NETWORK,tcp),child"), keepRules);
  if (keepRules && !keepGroups) {
    assert(out.rules.includes("RULE-SET,sites," + main));
    assert(out.rules.includes("IP-CIDR,192.0.2.0/24," + main + ",no-resolve"));
    assert(out.rules.includes("DOMAIN,local.example,DIRECT"));
    assert(out.rules.includes("DOMAIN,ad.example,REJECT"));
    assert(out["sub-rules"].child.includes("DOMAIN,example.org,📺 YouTube"));
  }
  const fallback = groups.find(g => g.name === "🐟 漏网之鱼");
  assert.equal(fallback.proxies[0], follow ? "DIRECT" : main);
  assert.equal(groups.filter(g => g["default-selected"] === main).length, follow ? 12 : 13);
  count++;
}

const chain = {
  ...sample, proxies: [...sample.proxies, { name: "Via", type: "http", "dialer-proxy": "Media" }],
  dns: { "nameserver-policy": { "rule-set:sites": "system" } }
};
const isolated = run(template, chain, {
  ...settings, KEEP_SUBSCRIPTION_RULES: false, KEEP_SUBSCRIPTION_GROUPS: false
});
assert(isolated["proxy-groups"].some(g => g.name === "Media" && g.hidden));
assert(isolated["rule-providers"].sites);
for (const threshold of [0, 2]) {
  const input = { ...sample, rules: ["DOMAIN,a.example,DIRECT", "DOMAIN,b.example,DIRECT"] };
  const out = run(template, input, { ...settings, KEEP_SUBSCRIPTION_RULES: true, DOMAIN_PACK_MIN: threshold });
  assert.equal(Boolean(out["rule-providers"].cv_domains_1), threshold === 2);
}
// Some Mihomo versions skip the rest of a sub-rule when the selected node
// cannot carry UDP. The parent must reject before a later DIRECT can match.
const strictFlags = { ...settings, KEEP_SUBSCRIPTION_RULES: false, KEEP_SUBSCRIPTION_GROUPS: false,
  ENABLE_CUSTOM_RULES: true, ENABLE_AD_BLOCK: true, FOLLOW_SUBSCRIPTION_MATCH: false };
const strict = run(template, sample, strictFlags);
const sets = strict["rule-providers"];
const remotes = Object.values(sets).filter(p => p.type === "http");
assert.equal(remotes.filter(p => p.format === "mrs").length, 23);
assert.equal(remotes.filter(p => p.format === "text").length, 21);
const rtcIndex = strict.rules.indexOf("RULE-SET,cv_route_priority-webrtc-cn,DIRECT");
const snippet = read("rules/webrtc-cn.yaml");
assert(snippet.includes(sets["cv_route_priority-webrtc-cn"].url));
const guard = strict.rules.findIndex(r => r.includes("PROCESS-NAME,WeChat"));
assert(guard >= 0 && guard + 2 < rtcIndex && snippet.includes(strict.rules[rtcIndex]));
for (const rule of strict.rules.slice(guard, guard + 3)) assert(snippet.includes(rule));
const stunSnippet = read("rules/webrtc-stun.yaml");
assert.equal(stunSnippet.split("\n").slice(1).join("\n").replaceAll(",(PROTOCOL,STUN)", ""),
  snippet.split("\n").slice(1).join("\n"));
const stunStrict = run(template, sample, { ...strictFlags, WEBRTC_STUN_GUARD: true, ...hosts[0] });
for (const rule of stunStrict.rules.slice(guard, guard + 3)) assert(stunSnippet.includes(rule));
for (const cidr of sets["cv_route_webrtc-lan"].payload) assert(snippet.includes(cidr));
const netflixGate = strict.rules.findIndex(r => r.endsWith(",cv_netflix_route"));
assert(netflixGate > 0);
assert(strict.rules.slice(0, netflixGate).every(r => r.includes("cv_route_priority-")));
assert(strict.rules.some(r => r.includes("cv_route_ads") && r.includes("(NOT,((RULE-SET,cv_route_priority-exclude-ads)))")));
for (const [key, target] of [["proxy", "🌐 国外网站"], ["github", "🐙 GitHub"], ["direct", "DIRECT"], ["ads", "REJECT"]]) {
  const test = "RULE-SET,cv_route_priority-" + key;
  const i = strict.rules.indexOf(test + "," + target);
  assert(i >= 0 && i < netflixGate);
  if (key === "proxy" || key === "github") assert.equal(strict.rules[i + 1], test + ",REJECT");
}
for (const p of remotes) {
  const file = p.url.split("/main/clash/")[1];
  assert.equal(p.interval, 43200);
  assert(file && file.startsWith(p.format === "mrs" ? "mrs/" : "priority/") && fs.existsSync(path.join(__dirname, "../../clash", file)));
}
const gate = strict.rules.findIndex(r => r.endsWith(",cv_services"));
const condition = strict.rules[gate].slice("SUB-RULE,(".length, -"),cv_services".length);
assert.equal(strict.rules[gate + 1], condition + ",REJECT");
assert(strict.rules[netflixGate + 1].endsWith(",REJECT") && strict.rules[netflixGate + 1].includes("NETWORK,udp"));
const foreign = strict.rules.findIndex(r => r.startsWith("RULE-SET,cv_route_foreign,"));
assert.equal(strict.rules[foreign + 1], "RULE-SET,cv_route_foreign,REJECT");
for (const key of ["private-ip", "cn-ip"]) {
  assert(strict.rules.includes("AND,((NOT,((DOMAIN-REGEX,.))),(RULE-SET,cv_route_" + key + ",no-resolve)),DIRECT"));
}

for (const key of ["netflix-domain", "netflix-ip", "ai", "youtube", "google", "github", "telegram",
                   "telegram-ip", "tiktok", "instagram", "facebook", "twitter", "disney"]) {
  const remote = "cv_route_" + key;
  const backup = remote + "-backup";
  const scope = key.startsWith("netflix") ? strict.rules[netflixGate] : condition;
  assert(scope.includes("RULE-SET," + backup));
  assert(scope.includes("RULE-SET," + remote + (key.endsWith("-ip") ? ",no-resolve)" : ")")));
  assert.equal(sets[backup].type, "inline");
  assert.equal(sets[backup].behavior, sets[remote].behavior);
  assert(sets[backup].payload.length > 0);
  const yaml = read("rules/" + key.split("-")[0] + ".yaml");
  const block = yaml.split("  " + backup + ":")[1];
  assert.deepEqual(JSON.parse(block.match(/payload: (\[[^\]]*\])/)[1]), sets[backup].payload);
  assert(yaml.includes(sets[remote].url));
}
for (const domain of ["claude.ai", "claude.com", "anthropic.com", "claudeusercontent.com", "openai.com"]) {
  assert(sets["cv_route_ai-backup"].payload.includes("+." + domain));
}
const noExit = run(template, {
  proxies: [{ name: "Local", type: "direct" }],
  "proxy-groups": [group("Proxy", "DIRECT", "PASS", "Local"), group("AI", "DIRECT", "Proxy")],
  rules: ["MATCH,DIRECT"]
}, { ...strictFlags, KEEP_SUBSCRIPTION_GROUPS: true });
for (const g of noExit["proxy-groups"]) {
  assert(!g.proxies.some(n => ["DIRECT", "PASS", "Local"].includes(n)), g.name);
}
assert.deepEqual(noExit["proxy-groups"].find(g => g.name === "Proxy").proxies, ["REJECT"]);
const providerOnly = run(template, { "proxy-providers": { example: {type: "inline", payload: []} } }, strictFlags);
for (const g of providerOnly["proxy-groups"]) {
  assert.equal(g["empty-fallback"], "REJECT");
  assert(g["exclude-type"].split("|").includes("Direct"));
}
console.log("Both scripts, %d switch combinations per variant, dependencies and domain packing passed.", count);
