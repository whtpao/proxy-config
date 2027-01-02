# Proxy Config · Clash 与 Shadowrocket 分流规则

为 Project Clash、Clash Verge Rev 和 Shadowrocket（小火箭）提供分流配置。**已收录的国内网站默认直连，国外网站和未匹配的请求默认走代理。** 两端共用域名和网段数据。仓库不提供节点或订阅。

[导入 Clash](#clash) · [导入小火箭](#shadowrocket小火箭) · [广告分组](#广告分组) · [验证分流](#验证分流) · [更新已有配置](#客户端何时生效) · [自定义规则](#两端共用的自定义域名和-ip)

## 选择配置

先在客户端添加自己的节点或订阅。右键或长按下表中的方案、脚本或主配置链接，即可复制原文地址。**同一份配置只选一种分流方式**，不要同时启用本项目的 YAML 方案和 JS 覆写。

| 客户端 | 推荐入口 | 也可选用 |
| --- | --- | --- |
| Project Clash · iPhone | [iPhone 规则方案](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/rule-scheme-ios.yaml) | [iPhone 覆写脚本](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override-ios.js) |
| Project Clash · Mac | [Mac 增强规则方案](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/rule-scheme-stun.yaml) | [Mac 增强覆写脚本](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override-stun.js) |
| Project Clash · 通用版 | [通用规则方案](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/rule-scheme.yaml) | [通用覆写脚本](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override.js) |
| Clash Verge Rev | [通用覆写脚本，复制全部代码](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override.js) | [手动合并 YAML 片段](clash/README.md#方式二--按需合并-yaml-片段) |
| Shadowrocket | [主配置 shadowrocket.conf](https://raw.githubusercontent.com/whtpao/proxy-config/main/shadowrocket/shadowrocket.conf) | 配套规则集随主配置加载 |

iPhone 和 Mac 增强方案需要内核支持 `PROTOCOL,STUN`。若检查配置时提示不支持该规则，选通用版。通用版仍按常用端口和主机名识别 STUN/TURN。[查看三个版本的通话规则](clash/README.md#国内-webrtc)

> 如果还在用旧仓库地址，请用表中的 `whtpao/proxy-config` 链接更新方案、覆写或主配置。只刷新规则集会沿用旧地址。更新前请备份本地修改。

## Clash

### Project Clash 规则库

1. 在「配置 → 规则库」导入上表的 YAML 方案。也可以先在「添加配置」中粘贴原文链接，再从「规则方案 → 来自配置链接」选择它。
2. 为当前配置选好自己的节点来源和刚导入的规则方案，停用同类覆写。保留「原始配置」会继续沿用原来的规则。
3. 选择「规则」模式，执行「检查配置」。打开「代理 → 🚀 节点选择」，选一个可用节点。

规则方案包含策略组和匹配顺序，不写入节点、DNS 或 TUN 设置。导入时请选择「规则方案」，单个 MRS 规则集无法替代它。需要给本地住宅出口切换上游时，见[独立切换前置节点](clash/README.md#独立切换住宅出口的前置节点)。客户端操作可参考 [Mac 指南](https://clash.md/zh/guide/macos) 和 [iPhone 指南](https://clash.md/zh/guide/ios)。

### 使用覆写脚本

- **Project Clash** 在「配置 → 覆写库」导入对应设备的 JS 原文链接。在当前配置的「覆写脚本」中选用它，执行「检查配置」。
- **Clash Verge Rev** 打开 [override.js 原文](https://raw.githubusercontent.com/whtpao/proxy-config/main/clash/override.js)，复制全部代码。要应用到全部订阅，在「订阅」页编辑「全局扩展脚本」。只改一份订阅时，右键该订阅，选择「扩展脚本」。选一个位置粘贴、保存并重载订阅。[扩展脚本说明](https://www.clashverge.dev/guide/extend.html)

切换到「规则」模式。默认覆写沿用订阅的节点和节点提供器，由本项目管理可见分组、分流规则和兜底策略。

### 只使用部分规则

如要保留自己的策略组和路由，从 [YAML 片段](clash/rules/) 挑选需要的分类，按[插入顺序](clash/README.md#方式二--按需合并-yaml-片段)合并。广告片段同时需要两个策略组。片段不能单独当作订阅导入。

### 选择节点

日常只需切换「🚀 节点选择」。以下 11 个服务组以及「🌐 国外网站」「🐟 漏网之鱼」默认都跟随它。

- Netflix、YouTube、TikTok、Disney+
- AI（ChatGPT、Claude、Gemini 等）、Google、GitHub
- Telegram、Instagram、Facebook、X（Twitter）

例如，在 Netflix 组单独选一个节点，随后切换主组，Netflix 会继续用原来选定的节点。要恢复跟随，在 Netflix 组重新选择「🚀 节点选择」。客户端保留了上次的手动选择时也可这样处理。

### 广告分组

**国内应用要求看广告才能继续时**，先把「🇨🇳 国内广告」改为 `DIRECT`，让「🌐 海外广告」保持 `REJECT`，然后重新打开页面。用完可切回 `REJECT`。

| Clash 分组 | 默认 | 其他选项 |
| --- | --- | --- |
| 🇨🇳 国内广告 | `REJECT` 拦截 | `DIRECT` 直连，或跟随「🚀 节点选择」 |
| 🌐 海外广告 | `REJECT` 拦截 | 跟随「🚀 节点选择」 |

分组看**广告请求的域名**。命中广告规则后，如果域名在国内域名集中，且不在国外域名集和 Google 域名集中，就进入国内组。其余广告进入海外组。切换会影响所有应用，国内应用也可能请求海外广告。[查看分类和误拦截处理](clash/README.md#广告分组)

首次增加这两个分组需要更新脚本或规则方案。小火箭的广告规则仍统一使用 `REJECT`。

## Shadowrocket（小火箭）

复制主配置地址即可，无需逐个添加规则集。

```text
https://raw.githubusercontent.com/whtpao/proxy-config/main/shadowrocket/shadowrocket.conf
```

1. 在「配置」点右上角「＋」，粘贴地址并下载。
2. 点 `shadowrocket.conf`，选择「使用配置」，回到首页将「全局路由」设为「配置」。
3. 在「代理分组」中分别为「国外网站」和「奈飞」选节点。AI、YouTube、Google、GitHub 等其他服务默认跟随「国外网站」，也可以单独选择。

[小火箭使用手册](https://github.com/LOWERTOP/Shadowrocket/wiki) · [查看主配置](shadowrocket/shadowrocket.conf) · [配套规则集](shadowrocket/rules/)

## 默认分流

规则按顺序匹配，第一条命中的规则决定出口。两端共享分类数据，部分通话规则和策略组随客户端而异。

1. **自定义策略优先。** 先查自定义广告，再查指定服务、代理和直连。通话域名和公共广告例外有各自的匹配位置。
2. **Netflix、公共广告和通话规则。** Netflix 和 Fast.com 优先于公共广告。随后处理公共广告、STUN/TURN 和本地网络，具体顺序见 [Clash 规则](clash/README.md#当前匹配顺序)和[小火箭模板](shadowrocket/template.conf)。
3. **指定国内 AI 和专属服务。** Kimi、通义千问、MiniMax、DeepSeek、Qoder 的[指定域名](clash/README.md#域名重叠时的出口)直连。例如 Gemini 命中 AI 组，GitHub 命中 GitHub 组，`google.cn` 等指定后缀走 Google 组。
4. **常用直连与通用域名。** 国内通话域名、Apple、Microsoft、Steam 国区和国内游戏默认直连。随后先查国内域名，再查国外域名。两份通用域名集重叠时，国内域名优先。
5. **国内 IP 和兜底。** 只有缺少域名时才按国内 IP 网段直连。有域名但未被收录的请求，即使解析到国内 IP，也由代理兜底。Clash 使用「🐟 漏网之鱼」，小火箭使用「国外网站」。

Clash 默认配置中，已命中专属代理服务的请求在没有可用节点时会失败或被拒绝，避免改走直连。规则只适用于客户端接管的连接，无法仅凭一个 IP 识别所有服务。[查看保护范围](clash/README.md#代理保护范围)

### 微信、钉钉和腾讯会议

Project Clash 的 Mac 增强版可以识别部分原生通话进程。iPhone 版为[已收录的通话域名](clash/priority/webrtc-cn.txt)保留例外。对无域名的 UDP 连接，只有同时匹配钉钉或腾讯会议各自的大陆媒体网段和端口，才会命中对应的媒体例外。常用 STUN/TURN 端口和主机名仍会单独检查。

iPhone 上其他应用访问相同的例外目标时也可能直连，未收录的通话服务器则可能走代理。出现通话异常时，先查连接记录、节点的 UDP 支持和[通话规则的适用范围](clash/README.md#国内-webrtc)。

## 验证分流

启用新配置后，**新建连接，查看目标域名、命中规则和最终节点**。以下为仓库默认设置的预期结果。单独固定过服务节点时，应以该组当前选择为准。

| 目标 | 预期结果 | 核对重点 |
| --- | --- | --- |
| `kimi.ai`、`qwen.ai`、`deepseek.com` | `DIRECT` | 国内 AI 例外 |
| `gemini.google.com` | AI | 专属服务先于 Google |
| `www.google.cn`、`fonts.googleapis.cn`、`fonts.gstatic.cn` | Google | 指定的 `.cn` 域名也可走代理 |
| `github.com` | GitHub | 不受 Microsoft 直连规则影响 |
| [Fast.com](https://fast.com/zh/cn/) | Netflix / 奈飞 | 测速后在「显示更多信息」查看客户端出口 |
| [IPIP](https://www.ipip.net/) 和 [IP.SB](https://ip.sb/) | 前者直连，后者走代理 | 对照两个出口的公网 IP |

遇到以下情况时，可以先检查配置和连接记录。

- **脚本第一行是 `<!DOCTYPE html>`**。导入的是 GitHub 网页，请改用[文件原文链接](#选择配置)。
- **分组正确，但自定义规则没有命中**。检查远程优先清单是否成功下载。首次加载失败又没有缓存时，自定义规则可能暂时失效。
- **用 `.invalid` 测试兜底却看到直连**。当前的[局域网规则](shadowrocket/rules/private.list)已收录 `.invalid`、`.test` 和 `.example` 后缀。验证兜底时，请在记录里查找真正命中 `MATCH` 或 `FINAL` 的连接。

## 规则更新

### 客户端何时生效

仓库发布后，设备需要成功加载新版文件。更新完请新建连接，已有长连接可能仍然使用旧出口。

| 变更 | Clash | Shadowrocket |
| --- | --- | --- |
| 仅更新公共域名或网段 | 等待自动检查，或手动刷新规则集 | 「编译配置」或「使用配置」刷新远程资源 |
| 在已有分类增删自定义条目 | 刷新优先清单和 MRS，移动分类时新旧两组都要刷新 | 自定义规则可能写入主配置，先备份再「更新配置 → 使用配置」 |
| 新增分组、调整顺序或切换版本 | 更新当前方案或覆写并重新加载 | 主配置有变动时，备份后更新并使用配置 |
| 只改 README | 无需操作 | 无需操作 |

- **Project Clash** 的远程优先清单和 MRS 每 12 小时检查一次。方案或覆写本身有变动时，在对应库更新链接来源。用本地文件导入的需换成新版文件。
- **Clash Verge Rev** 使用同样的规则集检查间隔。手动粘贴的脚本有变动时，重新复制原文、保存并加载订阅。手动合并的 YAML 片段也需自行同步。
- **小火箭** 的「更新配置」会覆盖本地改动。可从配置旁的 ⓘ 查看「规则集 URL」的下载状态。如需定时刷新，可在备份后启用「设置 → 配置 → 自动后台更新」。[更新方式说明](https://github.com/LOWERTOP/Shadowrocket/wiki)

## 两端共用的自定义域名和 IP

维护者在 [clash/custom.yaml](clash/custom.yaml) 中修改两端共用的规则。仓库公开，只填写可公开的域名或网段。节点地址、订阅链接、账号、密码和原始连接日志请留在本机。

例如，要让 `example.org` 及其子域名走代理，同时让 `login.example.net` 跳过公共广告检查，可把下列条目并入**已有的同名列表**，保留原有条目，每个键只写一次。

```yaml
proxy:
  - +.example.org
exclude-ads:
  - login.example.net
```

- `+.` 匹配所写域名及其所有下级域名。不加前缀只匹配完整域名。网段用 CIDR，填写到对应的 `-ip` 分类。[查看所有字段](clash/README.md#自定义规则)
- `exclude-ads` 只跳过公共广告检查，后续仍按正常规则分流。要指定直连用 `direct`，指定代理用 `proxy`，也可以填入 `github`、`netflix` 等服务分类。
- **自定义 `ads` 先于 `direct` 生效。** 例如现有规则将 `+.snssdk.com` 设为直连，同时把 `+.pangolin.snssdk.com` 列入广告。因此 `tp-pay.snssdk.com` 直连，`pangolin.snssdk.com` 默认拦截。若误拦来自自定义 `ads`，需要调整该条广告规则，单加 `exclude-ads` 无效。

**自行维护 Fork 时**，配置里的远程地址默认仍指向 `whtpao/proxy-config`。请检查 [Clash 模板](clash/template.js)、[方案生成器](.github/scripts/build_scheme.cjs)、[小火箭生成器](.github/scripts/shadowrocket.py)和[发布校验](.github/scripts/publish.py)等处的仓库地址，重新生成后核对实际下载地址。

## 仓库维护

| 想修改的内容 | 编辑源文件 | 发布结果 |
| --- | --- | --- |
| 两端自定义规则、小火箭配置结构 | [custom.yaml](clash/custom.yaml) 或 [template.conf](shadowrocket/template.conf) | [规则同步](https://github.com/whtpao/proxy-config/actions/workflows/netflix.yml)生成优先清单、MRS、小火箭主配置和配套规则集 |
| Clash 开关、分组或匹配逻辑 | [settings.json](clash/settings.json) 或 [template.js](clash/template.js) | [Clash 构建](https://github.com/whtpao/proxy-config/actions/workflows/clash.yml)生成通用、Mac 增强和 iPhone 三套 JS 与 YAML |

提交上述源文件到 `main` 后会触发对应工作流。上游规则计划在**每天北京时间 09:30**（UTC 01:30）同步，实际启动可能受排队影响。校验通过且内容有变化时才提交生成文件。请勿直接修改生成结果。[Clash 设置与开关](clash/README.md#修改设置)

<details>
<summary>查看生成文件、发布检查和同步失败的处理方法</summary>

| 生成文件 | 内容 |
| --- | --- |
| [Clash MRS](clash/mrs/) | 19 份域名集和 4 份 IP 集，以 [MetaCubeX](https://github.com/MetaCubeX/meta-rules-dat/tree/meta/geo) 数据为基础合并自定义规则 |
| [Clash 优先清单](clash/priority/) | 共 24 份，按版本引用。iPhone 通话媒体网段单独使用 |
| [小火箭通用域名](shadowrocket/domains/) | 从同批国内和国外 MRS 转换的两份域名集，保留精确和后缀匹配范围 |
| [小火箭配套规则](shadowrocket/rules/) | 15 份服务、广告、局域网、通话和国内网段规则 |
| [小火箭奈飞规则](shadowrocket/netflix/netflix.list) | [同步脚本](shadowrocket/netflix/sync.py)合并 Netflix 域名、网段和补充数据 |

[上游检查](.github/scripts/rule_guard.py)核对代表域名和异常网段变化，[共享规则测试](.github/scripts/test_shared_sets.py)比对两端通用域名、通话域名、局域网及国内网段。下载和测试任务只读，[发布任务](.github/workflows/publish.yml)核对来源提交、文件范围和远程地址后才写入。

如果同步失败，仓库会保留上次发布的结果。在 [Actions](https://github.com/whtpao/proxy-config/actions) 打开失败步骤。若生成期间 `main` 已更新，请基于最新提交重新运行。若域名或网段异常，先核对上游变更及影响范围。

</details>

## 提交前的隐私检查

只使用配置的用户可以跳过本节。向本仓库提交改动时，请把节点、订阅、密钥和 SSH 登录资料留在仓库外。私有目录、环境文件、证书私钥等常见文件名已列入 [.gitignore](.gitignore)。

每个新克隆都需要单独安装本地钩子。在仓库根目录核对[检查脚本](.github/scripts/privacy_guard.py)后，用 Python 3 执行以下命令。

```sh
python3 .github/scripts/privacy_guard.py install
python3 .github/scripts/privacy_guard.py staged
```

- 提交前检查 Git 作者和提交者的身份、已暂存的路径及文件内容。请用 `git config --local user.name` 配置公开 GitHub 用户名，用 `git config --local user.email` 配置[对应的 noreply 地址](https://github.com/settings/emails)。
- 保存提交说明时会再次检查文本。推送前逐条检查新提交，包含中途加入、随后又删除的内容。手动检查当前分支可运行 `python3 .github/scripts/privacy_guard.py audit`。
- 可选的 `remember` 子命令从标准输入读取每行一个域名或 IPv4 地址，用加盐指纹替换本地地址清单。域名也匹配下级域名。清单仅保存在 `.git/info` 下。请勿输入密码、密钥或订阅链接。

检查在本地离线执行，报错不回显命中值。安装器保留已有的其他钩子。检查脚本更新后请重新安装。钩子不覆盖网页编辑或未安装钩子的客户端，也无法识别所有敏感内容。提交前仍请核对 `git diff --cached`，生成的 MRS 另按规则工作流校验。

## 数据来源与许可

本仓库的许可见 [Apache-2.0](LICENSE)。第三方规则数据遵循各自的上游许可，见 [MetaCubeX 许可](https://github.com/MetaCubeX/meta-rules-dat/blob/master/LICENSE)。历史版本的通用域名集见 [Loyalsoldier 许可](https://github.com/Loyalsoldier/surge-rules/blob/master/LICENSE) 和 [GPL-3.0 文本](third-party/GPL-3.0.txt)。
