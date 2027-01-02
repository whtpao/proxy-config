// No real subscription, credentials or network requests.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.join(__dirname, "../../clash", file), "utf8");
const script = read("override.js");
const enhanced = read("override-stun.js");
const iphone = read("override-ios.js");
const settings = { ...JSON.parse(read("settings.json")), WEBRTC_STUN_GUARD: false, WEBRTC_IOS_CALLS: false };
const iosFlags = { WEBRTC_STUN_GUARD: true, WEBRTC_IOS_CALLS: true };
const mediaKey = "cv_route_priority-dingrtc-cn-ip";
const meetingKey = "cv_route_priority-wemeet-cn-ip";
const callKey = "cv_route_priority-webrtc-cn";
const iosSnippet = read("rules/webrtc-ios.yaml");
const iosRules = iosSnippet.split("\n").filter(s => s.startsWith("  - ")).map(s => s.slice(4));
assert.equal(iosRules.length, 6);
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
  assert.deepEqual(run(iphone, sample, host), run(template, sample, { ...settings, ...iosFlags, ...host }));
}
// With absent, mixed or incomplete host bindings, never send PROTOCOL to a generic Mihomo client.
for (const host of [{}, { __clashScriptConfig: "{}" }, { __hakoScriptProfileName: "" },
                    { __clashScriptConfig: "{}", __hakoScriptProfileName: "test" }]) {
  assert.deepEqual(run(enhanced, sample, host), compatible);
  assert.deepEqual(run(iphone, sample, host), compatible);
}
const nativeApps = ["WeChat", "WeChatHelper", "DingTalk", "DingMeeting", "DingMeetingBuddy",
  "TencentMeeting", "WemeetLauncher"];
const domesticAds = "🇨🇳 国内广告", globalAds = "🌐 海外广告";
const isAdGroup = g => [domesticAds, globalAds].includes(g.name);
function checkAdGroups(groups, main, enabled) {
  const ads = groups.filter(isAdGroup);
  assert.equal(ads.length, enabled ? 2 : 0);
  for (const g of ads) {
    assert.equal(g.type, "select");
    assert.equal(g["empty-fallback"], "REJECT");
    assert.equal(g["default-selected"], "REJECT");
    assert.deepEqual(g.proxies, g.name === domesticAds ? ["REJECT", "DIRECT", main] : ["REJECT", main]);
    assert(!g.use && !g["include-all"] && !g["exclude-type"]);
  }
}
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
  const mobile = run(template, sample, { ...flags, ...iosFlags, ...hosts[count % 2] });
  if (custom) {
    const providers = mobile["rule-providers"];
    assert(iosSnippet.includes(providers[callKey].url));
    assert(!mobile.rules.some(r => r.includes("PROCESS-NAME,")));
    const i = mobile.rules.findIndex(r => r.includes("PROTOCOL,STUN"));
    const [lan, proxy, reject, ding, meeting] = mobile.rules.slice(i, i + 5);
    assert.deepEqual(mobile.rules.slice(i, i + 5), iosRules.slice(0, 5));
    assert(lan.endsWith(",DIRECT") && lan.includes("cv_route_webrtc-lan,no-resolve"));
    assert(proxy.endsWith(",🌐 国外网站"));
    assert.equal(reject, proxy.replace(/,[^,]+$/, ",REJECT"));
    const criteria = [];
    for (const [rule, key, ports] of [[ding, mediaKey, "80/443/10000-50000"], [meeting, meetingKey, "443/8000-8008"]]) {
      const provider = providers[key];
      assert.equal(provider.behavior, "ipcidr");
      assert.equal(provider.format, "text");
      assert(provider.url.endsWith("/clash/priority/" + key.slice("cv_route_priority-".length) + ".txt"));
      assert(iosSnippet.includes(provider.url));
      const test = "AND,((NETWORK,udp),(DST-PORT," + ports + ")," +
        "(AND,((NOT,((DOMAIN-REGEX,.))),(RULE-SET," + key + ",no-resolve))))";
      assert.equal(rule, test + ",DIRECT");
      criteria.push(test);
      delete providers[key];
    }
    const extra = ",(AND,((PROTOCOL,STUN),(NOT,((OR,((RULE-SET," + callKey + "),(" + criteria.join("),(") + ")))))))";
    assert.equal(proxy.replace(extra, ""), out.rules[i + 1]);
    assert.equal(mobile.rules.filter(r => r.includes(extra)).length, 3);
    assert(i + 4 < mobile.rules.indexOf(iosRules[5]));
    // Apart from these five RTC rules and two media providers, all profile fields must match.
    mobile.rules.splice(i, 5, ...out.rules.slice(i, i + 3));
  }
  assert.deepEqual(mobile, out);
  const groups = out["proxy-groups"];
  const sets = out["rule-providers"];
  const main = groups[0].name;
  assert.equal(out.ipv6, ipv6 ?? true);
  assert.deepEqual(out.dns, { enable: false, ipv6: ipv6 ?? false });
  assert.deepEqual(out.tun, sample.tun);
  assert.equal(groups.some(g => g.name === "Media"), keepGroups);
  assert.equal(Boolean(sets.sites), keepRules);
  checkAdGroups(groups, main, ads);
  assert.equal(Boolean(sets.cv_route_ads), ads);
  assert.equal(Boolean(sets["cv_route_cn-domain"]), ads || custom);
  assert.equal(out.rules.filter(r => r.endsWith("," + domesticAds) || r.endsWith("," + globalAds)).length,
    ads ? 4 : 0);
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

// A subscription can already own our preferred provider names. An exception must never
// silently point at an unrelated subscription list or register its own list twice.
const collision = run(template, {
  ...sample,
  "rule-providers": {
    [callKey]: { type: "inline", behavior: "domain", payload: ["unrelated.example"] },
    [mediaKey]: { type: "inline", behavior: "ipcidr", payload: ["192.0.2.0/24"] },
    [meetingKey]: { type: "inline", behavior: "ipcidr", payload: ["198.51.100.0/24"] }
  },
  rules: ["RULE-SET," + callKey + ",Media", "RULE-SET," + mediaKey + ",Media,no-resolve",
    "RULE-SET," + meetingKey + ",Media,no-resolve"]
}, { ...settings, ...iosFlags, ...hosts[0], ENABLE_CUSTOM_RULES: true, KEEP_SUBSCRIPTION_RULES: true });
for (const key of [callKey, mediaKey, meetingKey]) {
  const resolved = key + "_2";
  assert.equal(collision["rule-providers"][key].type, "inline");
  assert.equal(collision["rule-providers"][resolved].type, "http");
  assert(!collision["rule-providers"][key + "_3"]);
  const checks = collision.rules.filter(r => r.includes("PROTOCOL,STUN"));
  assert.equal(checks.length, 3);
  assert(checks.every(r => r.includes("RULE-SET," + resolved)));
  assert(collision.rules.some(r => r.endsWith(",DIRECT") && !r.includes("PROTOCOL,STUN") &&
    r.includes("RULE-SET," + resolved)));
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
for (const [key, target] of [["proxy", "🌐 国外网站"], ["github", "🐙 GitHub"], ["direct", "DIRECT"], ["ads", globalAds]]) {
  const test = "RULE-SET,cv_route_priority-" + key;
  const i = strict.rules.indexOf(test + "," + target);
  assert(i >= 0 && i < netflixGate);
  if (key === "proxy" || key === "github") assert.equal(strict.rules[i + 1], test + ",REJECT");
}
// Custom ads keep priority over direct rules. Public ads retain the API and list exceptions.
const adSnippet = read("rules/ads.yaml");
for (const [source, forced] of [["cv_route_priority-ads", true], ["cv_route_ads", false]]) {
  const index = strict.rules.findIndex(r => r.includes("RULE-SET," + source + ")") &&
    r.endsWith("," + domesticAds));
  assert(index >= 0 && (forced ? index < netflixGate : index > netflixGate));
  const [cn, blockCN, foreign, blockForeign] = strict.rules.slice(index, index + 4);
  const test = foreign.slice(0, foreign.lastIndexOf(","));
  assert(foreign.endsWith("," + globalAds));
  assert.equal(cn, "AND,((" + test + "),(RULE-SET,cv_route_cn-domain)," +
    "(NOT,((RULE-SET,cv_route_foreign))),(NOT,((RULE-SET,cv_route_google))))," + domesticAds);
  assert.equal(blockCN, cn.replace(/,[^,]+$/, ",REJECT"));
  assert.equal(blockForeign, test + ",REJECT");
  if (!forced) {
    for (const api of ["graph.instagram.com", "graph-fallback.instagram.com"])
      assert(test.includes("(NOT,((DOMAIN-SUFFIX," + api + ")))"));
  }
  for (const rule of [cn, blockCN, foreign, blockForeign]) assert(adSnippet.includes("  - " + rule + "\n"));
}
// An airport may already have our preferred group and regional provider names.
const adConflict = run(template, {
  ...sample, "proxy-groups": [...sample["proxy-groups"], group(domesticAds, "Demo"), group(globalAds, "DIRECT")],
  "rule-providers": Object.fromEntries(["cn-domain", "foreign", "google"].map(key =>
    ["cv_route_" + key, { type: "inline", behavior: "domain", payload: ["unrelated.example"] }]))
}, { ...strictFlags, KEEP_SUBSCRIPTION_GROUPS: true, KEEP_SUBSCRIPTION_RULES: true });
for (const name of [domesticAds, globalAds]) {
  const alternative = adConflict["proxy-groups"].find(g => g.name === name + "·");
  assert.equal(alternative.proxies[0], "REJECT");
  assert.equal(adConflict.rules.filter(r => r.endsWith("," + alternative.name)).length, 2);
}
for (const key of ["cn-domain", "foreign", "google"]) {
  assert(adConflict.rules[0].includes("RULE-SET,cv_route_" + key + "_2)"));
  assert(!adConflict["rule-providers"]["cv_route_" + key + "_3"]);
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
checkAdGroups(noExit["proxy-groups"], "Proxy", true);
for (const g of noExit["proxy-groups"]) {
  if (g.name === domesticAds) continue;
  assert(!g.proxies.some(n => ["DIRECT", "PASS", "Local"].includes(n)), g.name);
}
assert.deepEqual(noExit["proxy-groups"].find(g => g.name === "Proxy").proxies, ["REJECT"]);
const providerOnly = run(template, { "proxy-providers": { example: {type: "inline", payload: []} } }, strictFlags);
for (const g of providerOnly["proxy-groups"]) {
  assert.equal(g["empty-fallback"], "REJECT");
  if (!isAdGroup(g)) assert(g["exclude-type"].split("|").includes("Direct"));
}
console.log("All three scripts, %d switch combinations per variant, dependencies and domain packing passed.", count);
