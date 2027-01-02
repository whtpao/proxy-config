# Clash 分流规则

请先在客户端添加节点或订阅，再从[首页的原文链接](../README.md#选择配置)选取适合设备的版本。Project Clash 可用规则方案或覆写脚本，Clash Verge Rev 使用通用覆写。已有自己的分流配置时，也可以只合并需要的 YAML 片段。同一份配置只选一种方式。

[开关与默认值](#修改设置) · [节点切换](#统一切换与单独选择) · [广告分组](#广告分组) · [匹配顺序](#当前匹配顺序) · [自定义规则](#自定义规则) · [通话例外](#国内-webrtc) · [客户端更新](../README.md#客户端何时生效)

## Project Clash 规则库方案

先按设备选择 [iPhone 方案](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/rule-scheme-ios.yaml)、[Mac 增强方案](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/rule-scheme-stun.yaml)或[通用方案](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/rule-scheme.yaml)。前两种方案需要内核支持 `PROTOCOL,STUN`，通用版按端口和主机名识别。[国内 WebRTC](#国内-webrtc) 列出了通话例外和验证方法。

在「配置 → 规则库」中导入 YAML，或从「添加配置」导入原文链接。在当前配置中选择自己的节点来源和新导入的规则方案，停用同类覆写。切换到规则模式，执行「检查配置」。详见 [Mac 使用指南](https://clash.md/zh/guide/macos) 和 [iPhone 使用指南](https://clash.md/zh/guide/ios)。

- **选节点**。方案使用 [include-all](https://clash.md/zh/guide/config/proxy-groups) 引入所选来源的节点和代理集合。主组和 13 个跟随组均可选节点，两个广告组另有固定选项，默认拦截。节点名称应唯一。方案不写入节点、机场地址、凭据、DNS 或 TUN 设置。
- **分流与更新**。规则顺序与下方脚本的默认分流一致，已展开子规则以便在规则库查看。内置备用规则随方案文件更新。远程 [MRS 规则集](https://clash.md/zh/guide/config/rule-providers) 请求间隔为 12 小时，部分资源更新后需重新激活配置。只导入本地文件时，修改组名或匹配顺序后需重新导入新版方案。
- **生成方式**。从公开模板读取 `ENABLE_CUSTOM_RULES` 和 `ENABLE_AD_BLOCK`，并用 `AUTO_TEST_INTERVAL_MINUTES` 控制独立前置测速。其余订阅、IPv6 和合并选项仅用于 JS。模板和开关变更时由同一工作流更新通用版、Mac 增强版和 iPhone 版。本地可在仓库根目录运行 `node .github/scripts/build_scheme.cjs` 重新生成。

### 独立切换住宅出口的前置节点

规则方案提供前置选择组，住宅节点的地址、端口和凭据只在本机保存。更新前请备份旧配置。更新后选用新版规则方案并检查配置，单独刷新 MRS 文件不会增加策略组。

1. 在本地给住宅出口起唯一的名字，以 🏠 开头。将该出口的 [dialer-proxy](https://clash.md/zh/guide/config/outbound/dialer-proxy) 设为下方完整组名。也可用仅添加本地出口的私人覆写脚本，放在当前配置的「覆写脚本」里。两种方式选一种，避免同名节点。不要再叠加会创建同名前置组或重建路由的脚本。
2. 在「代理 → 🛠️ 静态IP手动前置」选一个普通机场节点。「🔗 静态IP前置节点」默认指向这个手动组。
3. 在「🚀 节点选择」里选住宅出口，跟随组都会使用该出口。若只想给某一服务使用，就只在该服务组里选住宅出口。两个引用相同前置组的住宅出口共用同一前置选择。
4. 以后在手动前置组切换机场节点即可。新连接按新选择建立，已有长连接可断开重连。在连接记录中确认实际路径经过所选前置和住宅出口。

在本地住宅节点的定义中加入以下字段。

```yaml
dialer-proxy: "🔗 静态IP前置节点"
```

- **避免循环**。不要将前置指向主组或服务组。前置候选按类型及名称排除直连、拒绝、订阅提示和带 🏠、住宅、静态 IP、Residential、→ 等标记的出口。YAML 不能判断任意节点是否已有上游，请检查前置列表，避免把未标记的链式节点当作前置。没有可选前置时使用 `REJECT`。
- **可选测速**。在 [settings.json](settings.json) 中把 `AUTO_TEST_INTERVAL_MINUTES` 从 `0` 改成正整数，例如 `5`。生成后更新方案，「🔗 静态IP前置节点」可在「⚡ 静态IP自动前置」与手动组之间切换。自动组排在首位，客户端可能记住原选择。测速使用 Google 的 204 地址，启动时可能发出探测请求。改回 `0` 后更新方案即可移除测速组。
- **已有固定链式代理**。在客户端选择两个具体节点建好的链路仍按原来的前置连接。若界面只允许选择具体节点，可使用本地覆写将住宅出口绑定到前置组。直接编辑原始配置可能影响订阅更新，详见[官方说明](https://clash.md/zh/guide/proxy-chain)。

## 方式一 · 使用覆写脚本

[iPhone 覆写](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override-ios.js) · [Mac 增强覆写](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override-stun.js) · [通用覆写](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override.js)

```text
https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override.js
```

- **Project Clash** 在「配置 → 覆写库」中从链接导入，再打开正在使用的配置，进入「覆写脚本」选用它，点击「检查配置」。编辑器首行应为 JavaScript 注释。若看到 `<!DOCTYPE html>`，请用与设备对应的原文链接重新导入。参见 [Mac 使用指南](https://clash.md/zh/guide/macos)。
- **Clash Verge Rev** 复制原文的全部代码。在「订阅」页选择「全局扩展脚本」，或右键一个机场选择「扩展脚本」。保存、重新加载订阅。参见 [扩展配置与脚本](https://www.clashverge.dev/guide/extend.html)。

切到「规则」模式。当前设置用机场节点创建「🚀 节点选择」和 13 个跟随组。开启保留机场分组后，才会尝试沿用已有的「节点选择」「代理选择」、`Proxy` 或 `Proxies`。在连接详情中分别查看 `fast.com`、`gemini.google.com`、`www.youtube.com` 和 `github.com`，核对 Netflix、AI、YouTube 和 GitHub 的实际出口。

## 修改设置

1. 打开 [settings.json](settings.json)，在 GitHub 点铅笔编辑。只修改值，保留全部键。使用小写 `true`、`false`、`null` 和整数，不加引号、注释或末尾逗号。不要填写私人节点、密码或订阅链接。
2. 提交到 `main`。查看 [Build Clash override 运行记录](https://github.com/whtpao/proxy-config/actions/workflows/clash.yml)。生成任务由提交触发，与每天 09:30 的规则同步分开运行。
3. 规则库用户更新规则方案。脚本用户在 Project Clash 的覆写库更新链接脚本，或在 Clash Verge Rev 重新粘贴生成的原文。编辑过的本地副本如已脱离链接，请从原始链接重新导入。要停用整个脚本，在客户端取消选用或还原之前的扩展脚本。

| 设置 | 默认值 | 作用 |
| --- | --- | --- |
| `ENABLE_IPV6` | `null` | 保留订阅原有的 `ipv6` 和 `dns.ipv6`。设为 `true` 或 `false` 同时开启或关闭两项，保留 DNS 启用状态、TUN 及系统网络设置 |
| `ENABLE_CUSTOM_RULES` | `true` | 启用国内通话分流和常用 STUN/TURN 保护、局域网、指定国内 AI、Apple、Microsoft、Steam 国区、国内游戏和国内域名及 IP 直连。关闭后仍保留专属服务、Google 域名和国外域名分流 |
| `ENABLE_AD_BLOCK` | `true` | 生成国内和海外两个广告组，默认均拒绝。关闭后同时移除两组及相应规则，机场规则另行控制 |
| `KEEP_SUBSCRIPTION_RULES` | `false` | 保留订阅原兜底前的规则、子规则及其规则集。关闭后也会去掉机场的拒绝和广告规则，DNS 需要的集合除外 |
| `KEEP_SUBSCRIPTION_GROUPS` | `false` | 复用订阅分组。关闭后按模板创建主组与 13 个跟随组，广告组由上方开关控制。继续使用原节点和节点提供器 |
| `FOLLOW_SUBSCRIPTION_MATCH` | `false` | 默认兜底跟随主组，排除直连和放行。开启后单独采用原 `MATCH` 或 `FINAL` 目标，即使关闭机场规则也会尝试沿用，可能直连 |
| `AUTO_TEST_INTERVAL_MINUTES` | `0` | 仅用于规则库方案。0 只启用手动前置，正整数启用自动测速，单位为分钟 |
| `DOMAIN_PACK_MIN` | `16` | 连续同策略的普通域名规则达到阈值时合并。可填 `0` 关闭，或填至少 `2` 的整数 |

### 机场规则和分组如何搭配

| 保留规则 | 保留分组 | 效果 |
| --- | --- | --- |
| `true` | `true` | 专属服务优先，继续使用机场的其他规则和分组 |
| `false` | `true` | 使用仓库分流，保留机场的地区、测速等分组 |
| `true` | `false` | 机场规则继续匹配，目标改为对应的新服务组。纯直连组转为直连，拦截组转为拒绝，无法识别的普通组转到主组 |
| `false` | `false` | **当前设置**。统一使用仓库规则和分组。若也要忽略机场兜底，请保持 `FOLLOW_SUBSCRIPTION_MATCH` 为 `false` |

关闭机场分组时，节点链、下载代理及 DNS 必须引用的原组会作为隐藏依赖保留。原配置中的节点、节点提供器和凭据继续由客户端管理。

### 生成脚本如何维护

[生成器](../.github/scripts/build_clash.py) 把设置写入 [template.js](template.js) 的占位行，生成可独立运行的[通用覆写](override.js)、[Mac 增强覆写](override-stun.js)和 [iPhone 覆写](override-ios.js)。客户端无需再下载 JSON。修改分流逻辑请编辑模板，直接改生成文件会被覆盖。[工作流](../.github/workflows/clash.yml) 会检查键名、类型和脚本语法，并用模拟订阅验证开关组合。失败时不会自动发布新脚本，设置修正后重新提交即可。

在仓库根目录用 Python 3 和 Node.js 验证生成结果。

```sh
python3 .github/scripts/build_clash.py
node .github/scripts/test_clash.cjs
```

### 统一切换与单独选择

Netflix、AI、YouTube、Google、GitHub、Telegram、TikTok、Instagram、Facebook、X（Twitter）、Disney+、「国外网站」和「漏网之鱼」这 13 个组默认直接跟随主组。单独修改「国外网站」只影响命中该组的流量。ChatGPT、Claude、Gemini 等共用 AI 组。

| 操作 | 结果 |
| --- | --- |
| 在「节点选择」中从香港切到日本 | 所有跟随主组的服务一起切到日本 |
| 在 Netflix 组选择新加坡节点 | Netflix 固定在新加坡，其他组保持原选择 |
| 在 Netflix 组重新选择「节点选择」 | Netflix 立即跟随主组，以后也会一起切换 |

- 开启 `KEEP_SUBSCRIPTION_GROUPS` 后，订阅提供可用的自动测速或故障转移组时，也可以在主组或服务组中选用。脚本跳过会造成循环引用的候选。
- 保留机场分组时，脚本按完整名称和常用别名复用服务组，忽略开头的图标、空格和大小写。原自动策略或筛选条件作为可选子组保留。订阅中其他自定义策略组继续沿用原设置。
- 默认从主组、所有代理服务组、国外网站和兜底组排除直连与放行策略。国内直连和广告拦截仍按规则处理。
- 客户端可能记住此前手选的节点。如需统一切换，请将这些组的选项切回主组一次。

### 广告分组

国内应用需要观看广告才能使用功能时，在代理菜单中把「🇨🇳 国内广告」改为 `DIRECT`，保留「🌐 海外广告」为 `REJECT`，然后重新打开相关页面。用完可以切回 `REJECT`。首次启用需更新脚本或规则方案，单独刷新规则集不会增加分组。

| 分组 | 默认 | 其他选择 |
| --- | --- | --- |
| 🇨🇳 国内广告 | `REJECT` | `DIRECT` 或跟随节点选择 |
| 🌐 海外广告 | `REJECT` | 跟随节点选择 |

- 只有命中原有广告规则的请求才会分组。命中国内域名集、且未命中国外域名集和 Google 域名集的广告进入国内组。冲突或归属未知的广告进入海外组。各组选择独立生效。代理不支持 UDP 时，该组的 UDP 请求会被拒绝。
- 规则判断的是广告域名。国内应用也可能调用海外平台。选择直连会放行所有应用命中的国内广告，可能包括统计、日志或与业务共用的域名。需要精确排除某个公共广告域名时，见 [`exclude-ads` 的用法](#自定义规则)。
- 分组依赖当时加载的规则集。未被广告库收录或无法识别域名的请求按普通规则处理。即使关闭 `ENABLE_CUSTOM_RULES`，启用广告功能时仍会读取国内域名集用于分类，不会因此开启普通国内直连。
- 关闭 `ENABLE_AD_BLOCK` 会同时取消本仓库的两个广告组。保留的订阅规则、应用自身和系统 DNS 拦截仍可能影响访问。订阅若已有同名组，脚本会在新增组名末尾添加「·」以示区分。

### 当前匹配顺序

Clash 从上到下匹配，先命中的策略生效。新版覆写和规则方案先匹配[自定义的广告、代理和直连规则](#自定义规则)，再依次执行下列默认规则。

1. **Netflix** 优先。按域名匹配，只有目标 IP 时才匹配 Netflix 网段。
2. **公共广告**使用 `category-ads-all`，按[广告分组](#广告分组)处理。放过 `graph.instagram.com`、`graph-fallback.instagram.com` 及其子域名，继续匹配后续规则。
3. **WebRTC、局域网和指定国内 AI**。先检查[通话进程和 WebRTC](#国内-webrtc)，再检查本机和私有域名，缺少域名时才检查私有 IP。随后按下表中的域名后缀判断国内 AI。
4. **专属服务代理**依次匹配 AI、YouTube、Google、GitHub、Telegram、TikTok、Instagram、Facebook、X（Twitter）和 Disney+。即使同时命中国内域名集也优先走专属组。Telegram 只在没有域名时匹配 IP 网段。
5. **其余直连**依次匹配 `webrtc-cn`、Apple、Microsoft、Steam 国区、国内游戏和中国大陆域名。
6. **国外域名**交给「国外网站」，随后只对没有域名的请求判断国内 IP 直连，最后交给「漏网之鱼」。[小火箭](../README.md#shadowrocket小火箭)使用同一批国内外域名和国内 IP 网段，默认由「国外网站」兜底。

如重新开启保留机场规则，原订阅中第一个 `MATCH` 或 `FINAL` 之前的普通规则插在第 4 和第 5 步之间。专属服务只提前处理订阅顶层中识别出的明确拒绝规则。启用机场规则可能改变其他网站的出口。

### 代理保护范围

- **识别服务**靠规则中的域名和网段。能否在国内连通、解析到哪个地区，都不能说明该服务在当地可用。例如 `claude.ai`、`claude.com`、`api.anthropic.com` 和 `claudeusercontent.com` 走 AI 组。国内 IP 本身不会让这些域名直连。
- **远程规则暂时不可用**时，脚本和 YAML 仍有 11 组服务域名以及 Netflix 和 Telegram 的网段。内置规则与远程规则同时生效。快照来自[仓库中的 MRS](https://github.com/whtpao/proxy-config/tree/ebf5b85dd70309735e401e4017f24b07958c9f95/clash/mrs)，保留精确域名和后缀匹配，排除了下表的国内 AI 例外。每日同步只更新远程数据。上游删除或重新分配域名、网段时，内置记录仍生效，需同步维护模板和 YAML。
- **没有可用节点**时，当前脚本的代理组使用拒绝策略或返回连接失败。节点不支持 UDP 时，命中专属代理的 UDP 请求会被拒绝。请保留子规则之后的拒绝规则，防止内核跳过子规则后继续匹配直连。
- **仅对进入 Mihomo 规则模式的流量生效**。无法凭裸 IP 识别所有服务，缺少域名且未命中专属网段时，国内或私有 IP 仍可能直连。未收录的国内域名可能走代理。绕过客户端的流量、全局直连、用户另加的更高优先级规则不在保护范围内。

### 域名重叠时的出口

下表的固定域名规则同时匹配根域名和子域名。它们写在 [template.js](template.js) 的 `DIRECT_AI_DOMAINS` 和 `GOOGLE_CN_DOMAINS` 中，不随每日 MRS 数据同步改写。

| 服务 | 固定域名 | 策略 |
| --- | --- | --- |
| Kimi / Moonshot | `kimi.ai`、`kimi.com`、`moonshot.ai`、`moonshot.cn` | DIRECT |
| 通义千问 | `qwen.ai`、`qwen.com`、`qwenlm.ai` | DIRECT |
| MiniMax | `minimax.io`、`minimaxi.com` | DIRECT |
| DeepSeek | `deepseek.com`、`deepseek.cn` | DIRECT |
| Qoder | `qoder.com` | DIRECT |
| Google | `google.cn`、`googleapis.cn`、`gstatic.cn` | 🔎 Google |

例如 `fonts.googleapis.cn` 走 Google，`api.moonshot.ai` 直连。Gemini 和 YouTube 先于 Google 匹配，GitHub 先于 Microsoft 直连。其他服务也遵循相同顺序，如当前 Disney+ 规则集包含的 `shanghaidisneyresort.com` 会走 Disney+ 组。可在客户端连接记录中按目标域名核对。

## 方式二 · 按需合并 YAML 片段

除通话和广告片段引用的独立清单外，单独使用片段不会自动引入其他自定义优先清单。需要完整优先级时，请使用新版覆写或规则方案。广告片段包含两个独立的手选组，其他片段需配合已有策略组使用。若要手动配置统一切换，在各服务的 `select` 组中把主组名放在 `proxies` 首项，后面列出可单独选择的节点。主组不能反向引用这些服务组。按下表顺序合并需要的片段。保留订阅中的明确拒绝和广告例外在前。手动合并时，将 `cn.yaml` 的两条规则分开放置，让专属服务先于国内域名，国外域名先于国内 IP。

| 配置片段 | 用途 | 插入位置 |
| --- | --- | --- |
| [netflix.yaml](rules/netflix.yaml) | Netflix、Fast.com 和 Netflix IP | 通用代理规则之前 |
| [ads.yaml](rules/ads.yaml) | 国内和海外广告分组，保留公共广告排除清单和 Instagram Graph API 例外 | 自定义广告四条在自定义直连前，公共广告四条在 Netflix 之后 |
| [webrtc-cn.yaml](rules/webrtc-cn.yaml) | 常用 STUN/TURN 保护和国内通话应用直连 | 前三条在广告后、局域网前，最后一条在专属服务和其余订阅规则后、通用直连前 |
| [webrtc-stun.yaml](rules/webrtc-stun.yaml) | Project Clash Mac 增强版，额外识别明文 UDP STUN | 与通用版放置顺序相同 |
| [webrtc-ios.yaml](rules/webrtc-ios.yaml) | Project Clash iPhone 版，启用增强保护和通话目标例外 | 三个 WebRTC 片段只选一个。前五条在广告后、局域网前，最后一条在专属服务和其余订阅规则后、通用直连前 |
| [local.yaml](rules/local.yaml) | 本机、局域网、私有域名和 IP 直连 | 广告拦截之后 |
| [ai.yaml](rules/ai.yaml) | 指定国内 AI 直连，其余命中 AI 组的服务走代理 | 局域网之后、Google 之前 |
| [youtube.yaml](rules/youtube.yaml) | YouTube 和视频资源 | Google 之前 |
| [google.yaml](rules/google.yaml) | Google 服务，含上述三个 .cn 域名 | AI 和 YouTube 之后、国内域名之前 |
| [github.yaml](rules/github.yaml) | GitHub | Microsoft 直连之前 |
| [telegram.yaml](rules/telegram.yaml) | Telegram 域名、IPv4 和 IPv6 | 通用代理规则之前 |
| [tiktok.yaml](rules/tiktok.yaml) | TikTok | 同上 |
| [instagram.yaml](rules/instagram.yaml) | Instagram | 同上 |
| [facebook.yaml](rules/facebook.yaml) | Facebook | 同上 |
| [twitter.yaml](rules/twitter.yaml) | X（Twitter） | 同上 |
| [disney.yaml](rules/disney.yaml) | Disney+ 和迪士尼服务 | 同上 |
| [apple.yaml](rules/apple.yaml) | Apple 直连 | 专属服务和其余订阅规则之后 |
| [microsoft.yaml](rules/microsoft.yaml) | Microsoft 直连 | 同上 |
| [steam-cn.yaml](rules/steam-cn.yaml) | Steam 中国大陆服务直连 | 同上 |
| [games-cn.yaml](rules/games-cn.yaml) | 中国大陆游戏服务直连 | 同上 |
| [cn.yaml](rules/cn.yaml) 第一条 | 国内域名直连 | 专属服务及上述直连规则之后 |
| [foreign.yaml](rules/foreign.yaml) | 国外域名集 | 国内域名之后、国内 IP 直连之前 |
| [cn.yaml](rules/cn.yaml) 第二条 | 国内 IP 直连 | 最终兜底之前 |
| [fallback.yaml](rules/fallback.yaml) | 未匹配流量及 UDP 保护 | 替换末尾的兜底规则 |

- 使用广告片段时，把两个 `proxy-groups` 列表项加入配置，将其中的「🚀 节点选择」替换成实际主组名。复用 `cn.yaml`、`foreign.yaml`、`google.yaml` 时，重复的规则集只保留一份。
- 将片段的 `rule-providers`、`sub-rules` 子项分别并入同名字段，每个只定义一次。把 `rules` 列表项插到表中对应位置。片段不能单独作为订阅导入。
- 把片段中的策略组名换成已有的组名。手动合并时需自行从主组、服务组、国外网站、兜底组及其下级分组中排除直连和放行选项，并设置 `empty-fallback: REJECT`。

## 自定义规则

[custom.yaml](custom.yaml) 生成 Clash 的 23 个 MRS、独立文本清单和[小火箭主配置](../shadowrocket/shadowrocket.conf)中的自定义规则。小火箭用户请在发布后更新并使用主配置，详见[两端更新说明](../README.md#客户端何时生效)。只写公开的域名或网段。不要写订阅链接、节点地址或凭据。旧的 `custom-direct.txt` 已迁入 `direct`。

| 字段 | 合并目标 |
| --- | --- |
| `direct`、`ads`、`proxy` | 国内域名 `cn`、广告 `category-ads-all`、通用海外 `geolocation-!cn` |
| `webrtc-cn` | [国内通话域名](priority/webrtc-cn.txt)，独立匹配，不并入公共 MRS |
| `dingrtc-cn-ip` | [钉钉使用的阿里云 RTC 中国大陆音视频网段](priority/dingrtc-cn-ip.txt)，仅用于 iPhone 的无域名 UDP 媒体规则 |
| `wemeet-cn-ip` | [腾讯会议中国大陆音视频网段](priority/wemeet-cn-ip.txt)，仅用于 iPhone 的无域名 UDP 媒体规则 |
| `exclude-ads` | 公共广告例外，跳过广告判断后继续分流 |
| `github`、`netflix`、`apple`、`microsoft` | 各自同名域名集 |
| `ai` | 海外 AI 域名 `category-ai-!cn` |
| `google`、`youtube`、`telegram`、`tiktok`、`instagram`、`facebook`、`twitter`、`disney` | 各自同名域名集 |
| `steam-cn`、`games-cn`、`private` | `steam@cn`、`category-games@cn`、局域网域名 |
| `direct-ip`、`netflix-ip`、`telegram-ip`、`private-ip` | GeoIP 的 `cn`、`netflix`、`telegram`、`private`，使用 IPv4 或 IPv6 CIDR |

例如，把文件中已有的 `proxy: []` 和 `github: []` 分别改为以下列表，保留其他字段。每个字段只能出现一次。

```yaml
proxy:
  - +.example.org
github:
  - downloads.example.net
```

- `+.example.org` 匹配主域名和任意层级子域名。`downloads.example.net` 仅匹配这个完整域名。空分类写 `[]`。
- `exclude-ads` 让命中的域名跳过公共广告集及本地广告备份，继续匹配后续规则。例如公共广告集有 `+.example.org`，可仅为 `login.example.org` 放行。若还命中自己的 `ads`，请先从 `ads` 移除冲突规则。
- 删除自定义记录后，公共数据或本地快照中原有的规则仍然有效。

### 国内 WebRTC

| 使用场景 | 规则方案 | 覆写脚本 | 识别范围 |
| --- | --- | --- | --- |
| iPhone 的 Project Clash | [iPhone 方案](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/rule-scheme-ios.yaml) | [iPhone 覆写](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override-ios.js) | 默认开启明文 UDP STUN 识别，按下方通话目标保留例外 |
| 通用内核或需要关闭增强保护 | [通用方案](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/rule-scheme.yaml) | [通用覆写](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override.js) | 常用端口和 STUN/TURN 主机名 |
| Mac 的 Project Clash，需支持 `PROTOCOL,STUN` | [增强方案](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/rule-scheme-stun.yaml) | [增强覆写](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override-stun.js) | 在通用版基础上额外识别非标准端口的[明文 UDP STUN](https://github.com/ProjectClash/Clash/blob/main/tunnel/clash_protocol_probe.go#L79-L98) |

**只选一个入口**，重新加载脚本或方案，检查配置后使用规则模式并新建连接。仅刷新域名清单不会改变匹配逻辑。增强覆写在 `main` 运行时检查 Project Clash 的[脚本环境](https://github.com/ProjectClash/Clash-Client/blob/main/apple/ClashClient/Sources/ConfigUI/ScriptEngine.swift#L419-L456)，未识别时使用通用逻辑。增强 YAML 直接包含协议规则，其他内核可能无法载入。切回同类型的通用版即可关闭协议识别。

**Project Clash 通话排查**  需要代理的 UDP 通话请使用支持 UDP 的节点。如果连接记录显示 STUN 被提前拒绝，检查「不让网页查到真实 IP」是否启用。这个选项会[添加 STUN 拒绝规则](https://github.com/ProjectClash/Clash-Client/blob/main/apple/ClashClient/Sources/ConfigUI/ClientBehaviors.swift#L59-L89)，可能先于本方案的通话例外生效。关闭它会取消客户端这层拦截，浏览器访问例外目标时也可能直连。仅在了解这一影响、需要验证通话时调整，并用新连接复测。

**iPhone 如何决定通话出口**

1. 常用端口 `3478–3481`、`5349`、`19302–19309` 以及 STUN/TURN 主机名继续按原规则保护。命中通话域名也不会跳过这些检查。
2. 对其他能识别的 UDP STUN，[微信、钉钉和腾讯会议域名](priority/webrtc-cn.txt)跳过新增的协议检查，仍按广告、专属服务及通话直连规则处理。只有没有域名时，才匹配下面两条媒体直连规则。地址和端口须同时匹配同一条规则。
   - [钉钉使用的阿里云 RTC 大陆网段](priority/dingrtc-cn-ip.txt)仅匹配 UDP `80`、`443`、`10000–50000`，其中 `19302–19309` 仍由第 1 步保护。
   - [腾讯会议大陆网段](priority/wemeet-cn-ip.txt)仅匹配 UDP `443`、`8000–8008`。例如同一地址的 UDP STUN 在 `8008` 可直连，在 `8009` 仍受保护。
3. 其余命中的非本地 STUN 走代理，紧随其后的同条件拒绝规则防止不支持 UDP 的节点跳到后续直连。普通 UDP 继续按原有规则分流。

**隐私边界**  [iPhone 无法按进程区分应用](https://clash.md/zh/guide/config/inbound)。浏览器与原生应用访问同一例外目标时也可能直连，向对端暴露真实出口 IP。未知的通话服务器仍可能走代理。Mac 增强版使用可识别的原生通话进程，不继承 iPhone 的目标例外。

在 [custom.yaml](custom.yaml) 已有的 `webrtc-cn` 列表中维护微信、钉钉、腾讯会议的专用域名。提交后会生成 [Clash 域名清单](priority/webrtc-cn.txt) 与 [Shadowrocket 规则集](../shadowrocket/rules/webrtc-cn.list)。两个文件都由工作流生成。最后一条删除后保留 `webrtc-cn: []`。删除只会取消这条优先匹配，域名仍可能命中国内公共规则。

**媒体网段的维护**  在同一文件中分别维护两份 IP 清单。工作流只从 `custom.yaml` 生成清单，不自动抓取厂商数据。更新时重新核对用途、地域和端口，移除已经停用的网段。不要将这两份清单并入 `direct-ip`。Mac 和小火箭沿用各自的分流规则。

- **钉钉**的 `dingrtc-cn-ip` 只收录[阿里云官方清单](https://help.aliyun.com/zh/document_detail/2873220.html)中的中国大陆音视频集群。
- **腾讯会议**的 `wemeet-cn-ip` 按[官方防火墙指引](https://meeting.tencent.com/support/topic/1929/)核对。[企业版数据](https://cdn.meeting.tencent.com/upload/firewall/domain_ip.json)只取标明大陆城市的音视频媒体服务，排除海外和白板专用网段。[个人用户清单](https://cdn.meeting.tencent.com/upload/firewall/media_all_ip.txt)覆盖全球且经常变化，只取仓库国内 IP 库、[中国运营商路由表](https://github.com/gaoyifan/china-operator-ip/blob/ip-lists/china.txt)和 [chnroutes2](https://github.com/misakaio/chnroutes2/blob/master/chnroutes.txt)均完整覆盖的网段。2026-12-29 核对时，企业 85 段、个人 153 段，重合 70 段，合计 168 段。官方明确列出的是企业媒体端口，本配置对个人地址也只按这个较窄的 UDP 范围放行。
- **个人微信**尚未找到可核实的大陆音视频专用网段。继续使用通话域名，不将[公开规则中的单个地址](https://github.com/ACL4SSR/ACL4SSR/blob/master/Clash/Ruleset/Wechat.list)、整个腾讯网络、企业微信或通用音视频 SDK 地址加入例外。

**配置与检查**

- **添加域名**时，`+.dingtalk.com` 已经覆盖 `mcs.dingtalk.com` 及其下级域名。共享云服务只添加核实过的业务主机，避免把整个 `qq.com`、`tencent.com`、`aliyuncs.com` 或 `myqcloud.com` 纳入本类。此处不填 IP、进程名或端口。
- **公开 Clash 方案**在自定义强制策略、Netflix 和广告检查后识别常用 STUN/TURN。可识别的微信、钉钉和腾讯会议原生进程以及本地网络可直连。其余命中交给「国外网站」，节点不支持 UDP 时拒绝。普通通话域名在专属服务和保留的订阅规则之后、通用国内直连之前匹配。关闭 `ENABLE_CUSTOM_RULES` 会同时关闭本段通话规则。
- **检查是否启用了增强识别**。在生效配置中搜索 `PROTOCOL,STUN`，核对匹配条件和目标组。iPhone 版还应加载 `cv_route_priority-dingrtc-cn-ip` 和 `cv_route_priority-wemeet-cn-ip`。客户端自行插入的单条 `PROTOCOL,STUN,REJECT` 不能证明本方案已生效。
- **小火箭**使用端口和常用主机名通配符识别 STUN/TURN，不依赖进程名。首次更新并使用主配置后，可单独刷新 `webrtc-cn.list`。两个客户端都应选支持 UDP 的代理节点。
- **检查连接**时，`quic.conn.wemeet.qq.com:8080` 等业务地址应直连。浏览器连接 `stun.example.org:443` 或非本地目标的 3478–3481、5349、19302–19309 端口时应走代理。Clash 也识别以点或连字符分隔的 STUN/TURN 标签，包括常见数字后缀。增强版可用同一非标准端口分别检查 STUN 和普通 UDP，只有识别出的 STUN 会触发新增条件。保护只覆盖客户端接管并成功识别的流量，无法覆盖所有加密中继、其他点对点媒体或绕过隧道的连接。

核对来源包括[腾讯会议防火墙指引](https://meeting.tencent.com/support/topic/1929/)、[阿里云 RTC 白名单](https://help.aliyun.com/zh/document_detail/2873220.html)、[钉钉域名规则](https://github.com/v2fly/domain-list-community/blob/master/data/dingtalk)和[微信公开清单](https://github.com/blackmatrix7/ios_rule_script/blob/master/rule/Clash/WeChat/WeChat.list)。厂商防火墙清单还包括统计、共享云服务与海外业务，不宜全量转为直连规则。

### 冲突处理

[生成器](../.github/scripts/custom_rules.py) 保留 23 个合并后的 MRS，另从 `custom.yaml` 单独生成[优先清单](priority/)。明确指定的策略优先于公共规则和本地快照。`webrtc-cn` 的直连动作只对前面尚未决定的流量生效。iPhone 还在前面的 STUN 条件中引用此清单。无需修改或清空国内白名单。

| 自定义项 | 同时命中的默认规则 | 新版结果 |
| --- | --- | --- |
| `proxy` | 国内直连、Apple 或微软 | 交给「国外网站」，默认跟随主组 |
| `direct` | 海外服务、广告或其他代理 | 直连，包含原本受代理保护的地址 |
| `github` | 国内直连或微软 | GitHub 组 |
| `ads` | 国内直连或其他服务 | 按广告域名交给国内或海外广告组，两组默认均拒绝 |
| `webrtc-cn` | 公共广告或专属代理 | 保留更早的处理结果，普通业务域名直连 |
| `exclude-ads` | 公共广告集或本地广告备份 | 跳过这次广告匹配，仍可能命中其他策略 |

同一域名命中多个自定义分类时，先匹配到的规则生效。更具体的域名不会自动获得更高优先级。默认顺序如下。

1. 自定义 `ads`。
2. Netflix、GitHub、AI、YouTube、Google、Telegram、TikTok、Instagram、Facebook、X、Disney+。
3. 通用 `proxy`，然后是 Apple、Microsoft 和 `direct`。
4. 仅当请求没有域名时，依次查 Netflix、Telegram 和直连网段。

例如，`+.snssdk.com` 在 `direct` 中，`+.pangolin.snssdk.com` 在 `ads` 中。默认设置下，`pangolin.snssdk.com` 及其下级域名进入广告组，`tp-pay.snssdk.com`、`i.snssdk.com`、`mcs.snssdk.com` 仍直连。若同时指定了宽泛的广告后缀和更具体的直连域名，后者也不能覆盖先命中的广告规则。请先核对 `ads` 的匹配范围和[开关设置](#修改设置)。

### 更新与验证

1. 提交到 `main` 后[查看同步结果](https://github.com/whtpao/proxy-config/actions/workflows/netflix.yml)。工作流从上游原始数据重新合并、去重并校验，失败时保留仓库上一版。请勿直接修改 `mrs/` 或 `priority/` 中的生成文件。
2. 通用版和 Mac 增强版默认各加载 21 份远程文本清单，iPhone 版额外加载两份通话媒体网段清单，共 23 份。三个版本另各用 23 个 MRS。空分类的清单只含注释。首次从没有优先清单的旧版本升级时，请重新加载脚本或方案。
3. 在已有分类中增删条目，无需重导脚本。等待每 12 小时一次的检查，或手动刷新全部规则集。跨分类移动域名时，同步刷新新旧清单及相关 MRS。GitHub Raw 可能短暂缓存旧版。建立新连接，检查对应的 `cv_route_priority-` 规则。例如，`proxy` 对应 `cv_route_priority-proxy`，`direct` 对应 `cv_route_priority-direct`。
4. 优先匹配需要对应清单已经加载。下载失败时可沿用有效缓存。首次下载失败且无缓存时，尚未加载的自定义项无法覆盖原规则，流量可能按本地白名单直连。此时请先检查规则集加载状态。

## 规则来源与更新

23 个远程规则集（19 个域名集、4 个 IP 集）来自 [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat/tree/meta/geo)。[仓库工作流](../.github/workflows/netflix.yml) 计划每天北京时间 09:30 同步到 [mrs/](mrs/)，校验通过且有变化才提交。规则方案、脚本和 YAML 片段都从本仓库读取规则，Mihomo 按 `interval: 43200` 每 12 小时检查一次。手动粘贴的脚本或片段需要自行同步版本。
