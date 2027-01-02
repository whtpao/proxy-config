// Build a Project Clash rule scheme from public routing logic only, with no profile input.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const base = path.join(__dirname, "../../clash");
const read = name => fs.readFileSync(path.join(base, name), "utf8");
const settings = JSON.parse(read("settings.json"));
// Render the three entry points from the same template, with no subscription data.
function routing(variant) {
  return vm.runInNewContext(
    read("template.js") + "\n({ config: main({}), info: INFO.source })",
    { ...settings, KEEP_SUBSCRIPTION_RULES: false, KEEP_SUBSCRIPTION_GROUPS: false,
      FOLLOW_SUBSCRIPTION_MATCH: false, WEBRTC_STUN_GUARD: variant !== "standard",
      WEBRTC_IOS_CALLS: variant === "ios",
      __clashScriptConfig: "{}", __clashScriptProfileName: "" }, { timeout: 3000 }
  );
}
const { config, info } = routing("standard");
const groups = config["proxy-groups"];
const sets = config["rule-providers"];
const main = groups[0].name;
const names = new Set(groups.map(g => g.name));
assert.equal(names.size, groups.length);
assert(!config.proxies && !config["proxy-providers"]);
// Local exits point to the selector by this exact name. Keep the candidate
// groups independent of the main and service groups to avoid a routing cycle.
const front = "🔗 静态IP前置节点";
const manual = "🛠️ 静态IP手动前置";
const auto = "⚡ 静态IP自动前置";
const minutes = Object.hasOwn(settings, "AUTO_TEST_INTERVAL_MINUTES") ? settings.AUTO_TEST_INTERVAL_MINUTES : 0;
assert(Number.isSafeInteger(minutes) && minutes >= 0 && minutes * 60 <= 0x7fffffff,
  "AUTO_TEST_INTERVAL_MINUTES must be a non-negative integer in minutes");
const frontChoices = minutes ? [auto, manual] : [manual];
const excludeTypes = "Direct|Pass|PassRule|Compatible|Dns|Reject|RejectDrop";
const excludeExits = "(?i:" + info + "|🏠|住宅|静态 *IP|静態 *IP|residential|→|链式|鏈式)";
assert.equal(new Set([...names, front, manual, auto]).size, groups.length + 3);
const quote = JSON.stringify;
function entryGroups() {
  const lines = [
    "", "  # 本地住宅出口使用 dialer-proxy 指向这个组。前置候选不能包含出口本身。",
    "  - name: " + quote(front), "    type: select",
    "    proxies: " + quote(frontChoices), "    default-selected: " + quote(frontChoices[0]),
    "    empty-fallback: REJECT"
  ];
  for (const name of frontChoices) {
    lines.push("  - name: " + quote(name), "    type: " + (name === manual ? "select" : "url-test"),
      "    include-all: true", "    exclude-filter: " + quote(excludeExits),
      "    exclude-type: " + excludeTypes, "    empty-fallback: REJECT");
    if (name === auto) lines.push('    url: "https://www.gstatic.com/generate_204"',
      "    interval: " + minutes * 60, "    tolerance: 80", "    timeout: 5000",
      "    lazy: true", '    expected-status: "204"');
  }
  return [...lines, ""];
}
const output = [
  "# Project Clash 规则方案 · 在配置中另选节点来源，使用规则模式。",
  "# 从公开模板生成，不含节点、账号、订阅、DNS 或 TUN 设置。",
  "# 请勿同时启用同仓库的 override.js。", "",
  "proxy-groups:"
];
for (const g of groups) {
  assert.equal(g.type, "select");
  // Explicit ad controls must not inherit include-all or filters that remove REJECT/DIRECT.
  if (g.name !== main && g["default-selected"] === "REJECT") {
    assert.equal(g.proxies[0], "REJECT");
    assert.equal(g["empty-fallback"], "REJECT");
    assert.equal(g.proxies.at(-1), main);
    output.push("  - name: " + quote(g.name), "    type: select",
      "    proxies: " + quote(g.proxies), "    default-selected: REJECT", "    empty-fallback: REJECT");
    continue;
  }
  assert.equal(g.proxies.length, 1);
  assert.equal(g.proxies[0], g.name === main ? "REJECT" : main);
  output.push("  - name: " + quote(g.name), "    type: select");
  if (g.name !== main) {
    output.push("    proxies: " + quote([main]), "    default-selected: " + quote(main));
  }
  output.push("    include-all: true", "    exclude-filter: " + quote("(?i:" + info + ")"),
    "    exclude-type: " + excludeTypes, "    empty-fallback: REJECT");
  if (g.name === main) output.push(...entryGroups());
}
output.push("", "rule-providers:");
function emitProvider(lines, key, p) {
  assert.match(key, /^cv_route_[a-z0-9@!-]+$/);
  assert(["domain","ipcidr"].includes(p.behavior));
  lines.push("  " + key + ":", "    type: " + p.type, "    behavior: " + p.behavior);
  if (p.type === "inline") {
    assert(p.payload.length > 0);
    lines.push("    payload:");
    for (const item of p.payload) lines.push("      - " + quote(item));
  } else {
    assert.equal(p.type, "http");
    const priority = key.startsWith("cv_route_priority-");
    assert.equal(p.format, priority ? "text" : "mrs");
    assert.equal(p.proxy, main);
    const prefix = "https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/";
    assert(p.url.startsWith(prefix + (priority ? "priority/" : "mrs/")) && fs.existsSync(path.join(base, p.url.slice(prefix.length))));
    lines.push("    format: " + p.format, "    url: " + quote(p.url), "    path: " + quote(p.path),
      "    interval: " + p.interval, "    proxy: " + quote(main));
  }
}
for (const [key, p] of Object.entries(sets)) emitProvider(output, key, p);

// Flatten service tables for the rule editor. If UDP skips a selected node,
// repeat the same condition with REJECT before any broader DIRECT rule.
function writeScheme(name, variant) {
  const source = variant === "standard" ? config : routing(variant).config;
  const lines = output.slice();
  const providers = source["rule-providers"];
  const shared = { ...providers };
  // Only the iPhone media providers can differ. Groups and service tables stay the same.
  if (variant === "ios" && settings.ENABLE_CUSTOM_RULES) {
    for (const key of ["cv_route_priority-dingrtc-cn-ip", "cv_route_priority-wemeet-cn-ip"]) {
      assert.equal(providers[key].behavior, "ipcidr");
      emitProvider(lines, key, providers[key]);
      delete shared[key];
    }
  }
  assert.deepEqual(JSON.parse(JSON.stringify(shared)), JSON.parse(JSON.stringify(sets)));
  for (const field of ["proxy-groups", "sub-rules"]) {
    assert.equal(JSON.stringify(source[field]), JSON.stringify(config[field]));
  }
  const rules = [];
  const tables = source["sub-rules"];
  const pair = (condition, target) => {
    assert(names.has(target));
    rules.push(condition + "," + target, condition + ",REJECT");
  };
  for (let i = 0; i < source.rules.length; i++) {
    const r = source.rules[i];
    if (r.startsWith("SUB-RULE,")) {
      const table = r.slice(r.lastIndexOf(",") + 1);
      const cond = r.slice("SUB-RULE,(".length, r.lastIndexOf("),"));
      const entries = tables[table];
      assert.equal(entries.at(-1), "MATCH,REJECT");
      if (table === "cv_netflix_route") {
        assert.equal(entries.length, 2);
        assert.equal(source.rules[++i], "AND,((NETWORK,udp),(" + cond + ")),REJECT");
        pair(cond, entries[0].slice("MATCH,".length));
      } else {
        assert.equal(table, "cv_services");
        assert.equal(source.rules[++i], cond + ",REJECT");
        for (const rule of entries.slice(0, -1)) {
          const at = rule.lastIndexOf(",");
          pair(rule.slice(0, at), rule.slice(at + 1));
        }
      }
    } else if (r.startsWith("MATCH,")) {
      assert.equal(source.rules[++i], "NETWORK,udp,REJECT");
      pair("NETWORK,udp", r.slice(6));
      rules.push(r);
    } else rules.push(r);
  }
  assert(rules.at(-1).startsWith("MATCH,"));
  if (variant === "mac") {
    lines.unshift("# Project Clash Mac 增强版 · 需支持 STUN 协议识别。关闭同类覆写，iPhone 请用 rule-scheme-ios.yaml。");
  } else if (variant === "ios") {
    lines.unshift("# Project Clash iPhone 版 · 默认启用 STUN 增强保护和国内通话目标例外。请关闭同类覆写。");
    assert(!rules.some(rule => rule.includes("PROCESS-NAME,")));
  }
  const guarded = rules.filter(rule => rule.includes("PROTOCOL,STUN"));
  assert.equal(guarded.length, variant !== "standard" && settings.ENABLE_CUSTOM_RULES ? 3 : 0);
  lines.push("", "rules:");
  for (const rule of rules) {
    for (const [, key] of rule.matchAll(/RULE-SET,([^,)]+)/g)) assert(Object.hasOwn(providers, key));
    const target = rule.slice(rule.lastIndexOf(",") + 1);
    assert(names.has(target) || ["DIRECT","REJECT"].includes(target));
    lines.push("  - " + quote(rule));
  }
  fs.writeFileSync(path.join(base, name), lines.join("\n") + "\n");
  console.log(name, groups.length + 1 + frontChoices.length, "groups,", Object.keys(providers).length, "providers,", rules.length, "rules");
}
writeScheme("rule-scheme.yaml", "standard");
writeScheme("rule-scheme-stun.yaml", "mac");
writeScheme("rule-scheme-ios.yaml", "ios");
