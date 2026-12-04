<!--
  Copyright 1999-2026 Alibaba Group Holding Ltd.

  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
-->

# Console 规范

本文定义 Nacos Console 领域。Console 是面向运维人员的管理体验层，包含 Web UI、Console API
后端，以及让 UI 能够在和 Nacos Server 合并部署或独立部署时工作的部署桥接能力。

Console 不拥有 Config、Naming、AI Registry、Core 运维、Auth 或插件领域数据。它负责把这些
领域能力适配成 UI 工作流，并必须保持各领域规范定义的语义。

## 1. 范围

Console 负责：

- Web UI 入口、静态资源、默认 UI 选择、console guide 和 announcement 展示；
- UI 使用的 `/v3/console/*` HTTP API；
- Console 请求过滤、参数校验、CORS、异常映射和 Console 鉴权配置；
- 将 UI 工作流映射到合并部署下本地域服务，或独立 Console 部署下远端 Server API 的
  handler/proxy 层；
- 独立 Console 部署配置和远端 Server member 解析；
- Config、Naming、AI 等 Console 模块的功能开关。

Console 不负责：

- Config 数据生命周期、历史、灰度发布、监听状态和 dump 规则，这些由
  [Config 规范](../config/config-spec.md)定义；
- Naming 服务、实例、元数据、健康检查、订阅和一致性语义，这些由
  [Naming 规范](../naming/naming-spec.md)定义；
- AI 资源模型和生命周期，这些由 [AI Registry 规范](../ai/ai-registry-spec.md)定义；
- namespace、集群 member、服务端状态、插件状态或 server loader 语义，这些由
  [Core 运维规范](../core/core-operations-spec.md)定义；
- 鉴权插件行为和 RBAC 语义，这些由[鉴权与权限规范](../auth/auth-permission-spec.md)定义；
- 插件扩展契约，这些由[插件规范](../plugin/plugin-spec.md)定义。

## 2. 部署模型

Nacos 3.x 将 Console 网络入口和 Server HTTP API 网络入口拆分。部署模型由
`nacos.deployment.type` 控制：

| 类型 | 含义 | 预期场景 |
| --- | --- | --- |
| `merged` | 默认模式。Core、Server Web 和 Console 在同一进程中运行。 | 本地体验、简单部署或兼容场景。 |
| `server` | Server 不带 Console 运行。 | 生产 Server 集群，尤其是 Console 独立部署时。 |
| `console` | Console 不带本地 Nacos Server 领域服务运行。 | 独立 UI/backend 部署，用于隔离管理面。 |

规则：

- `merged` 必须启动 core context、server web context 和 console context；
- `server` 必须启动服务端上下文，不得暴露 Console UI 或 Console API；
- `console` 只启动 console context，领域数据必须来自远端 Nacos Server 节点；
- 不支持的 deployment type 必须在 bootstrap 阶段快速失败；
- Console 部署必须被视为内部网络组件。Nacos 定位为 IDC/内部基础设施组件，不应直接暴露在公网。

## 3. 端口与 Context Path 模型

Nacos 3.x 为服务 API 和 Console 使用独立网络端口：

| 端口 | 用途 |
| --- | --- |
| 默认 `8848` | Nacos HTTP Open/Admin API 端口。 |
| 默认 `9848` | 客户端 gRPC 端口。 |
| 默认 `9849` | 服务端之间的 gRPC 端口。 |
| 默认 `7848` | JRaft 服务端端口。 |
| 默认 `8080` | Nacos Console UI 和 Console API 端口。 |

规则：

- Console 端口由 `nacos.console.port` 独立配置；
- Console context path 由 `nacos.console.contextPath` 配置；
- console-only 部署访问远端 Nacos Server 的 context path 由
  `nacos.console.remote.server.context-path` 配置，默认 `/nacos`；
- Server HTTP API context path 不属于 Controller 映射，其规则见
  [HTTP API 规范](../http-api/api-spec.md)；
- 对外暴露应保持最小化。典型部署中只应向预期的内部调用方暴露 Console 端口和客户端 gRPC
  端口，服务端之间的端口应保持私有。

## 4. Console API 受众

Console API 是 UI 后端 API，不是 Open API，也不应作为推荐自动化接口展示。自动化客户端应使用
Admin API 或 Maintainer SDK，除非某能力被明确设计为仅控制台可用。

规则：

- Console API 必须使用 `/v3/console/{module}/...` 受众前缀；
- 需要鉴权的 Console API 必须声明 `ApiType.CONSOLE_API`；
- Console API 可以使用面向 UI 的请求和响应模型，但 JSON 响应仍应遵循共享 `Result<T>`
  规则，除非[响应与错误规范](../http-api/response-error-spec.md)定义了例外；
- Console API 可以比 Open API 演进得更快，但文档化行为发生不兼容变更时仍需要迁移说明；
- Console API 行为不得重新定义 Config、Naming、AI Registry、Core 运维、Auth 或插件规范
  已拥有的领域语义。

当前 v3 Console API 范围由 [V3 API 范围](../http-api/v3-api-surface.md)描述。

远程 Admin 业务错误遵循[响应与错误规范](../http-api/response-error-spec.md)：独立 Console
保留上游 HTTP 状态、业务码、摘要和字符串详情，不应将类型化业务失败统一转换为 `SERVER_ERROR`。

## 5. UI 入口与静态资源

Console 负责浏览器入口和静态资源服务行为：

- `/` 跳转到默认 UI 版本；
- `nacos.console.ui.default` 选择 `next` 或 `legacy`，默认 `next`；
- `nacos.console.ui.enabled` 控制是否开启开源 Console UI；
- `announcement` 和 `console-guide` 内容在存在配置文件时作为展示内容读取；
- 静态资源路径和浏览器资源可以排除鉴权，但该排除范围不得包含领域修改 API。
- Next Console 顶栏的多语言导航文字不得将已认证用户的菜单和退出登录操作挤出桌面视口。

Console guide 和 announcement 内容属于 UI 展示数据，不是标准 Core 服务端状态，也不得作为领域配置使用。

本分支发行 Arco Console，不包含 `static/legacy/**`：删除已提交的 Legacy 构建资源，
Maven 资源打包和 Arco 集成工具均排除该目录；Legacy 入口缺失时，即使配置选择 `legacy` 也回退到 Next。
随包 bootstrap/distribution 配置默认设置 `nacos.console.ui.legacy.enabled=false` 和
`nacos.console.ui.notices.enabled=false`；升级既有部署时，需将这两个值应用到保留的配置中。
Legacy/历史入口、直接静态资源及 UI 法律声明下载返回空 HTTP 404。
LICENSE、NOTICE 与第三方声明继续保留在发行产物中，仅关闭 HTTP 可见性。

`console-ui-arco` 是独立静态部署的 React/Arco 管理界面，复用既有 Console/Auth API，
不增加服务端 UI 默认选项或修改客户端协议。其运行时配置独立指定展示名称和同源 API 代理前缀；
演示入口必须明确标识，演示操作仅访问浏览器内的示例数据，真实登录失败不得自动转入演示模式。
Console 的 context 根路径 `/` 和 `/index.html` 直接返回带品牌配置的页面；旧 `/next/` 和
`/next/index.html` 跳转到 context 根路径，浏览器保留 hash 页面位置。根路径 `/assets/**`、`/js/**`、`/css/**`、`/img/**`、固定 SVG 资源和
`/runtime-config.js` 映射内部 Next/Arco 资源，不改变 API 路径。声明文件下载屏蔽同样覆盖
根路径下 NOTICE、LICENSE 和 THIRD_PARTY_NOTICES.md。
Arco 配置编辑器为 YAML、JSON、HTML 提供格式化按钮和 Alt/Option+Shift+F 快捷键。
格式化仅修改当前草稿、支持撤销且不自动发布；YAML 保留注释和标量内容，语法错误时保留原草稿。
异步格式化不得覆盖后续编辑或已切换的模型/语言；只读视图和不支持的格式不提供可用格式化操作。
Arco 遇到 HTTP 401、响应业务码 401 或明确的 token 无效/过期响应时，清除匹配当前凭据的会话，
返回登录页并持续提示“登录信息已失效，请重新登录”；普通权限不足不得注销用户。
旧请求失败不得清除重新登录后的新凭据；未预期的页面渲染异常必须提供刷新和重新登录入口，避免白屏。
显式演示预览链接不得覆盖已有的真实账号会话；退出预览时移除演示标记并恢复原会话。
Arco 实例上下线操作必须等待同一资源身份的查询结果反映目标状态后再显示完成，避免更新后的首次查询
仍返回旧元数据时将过期状态保留在界面上。
切换命名空间使用 Namespace ID；配置发布与实例更新必须携带打开操作时对应的空间和资源身份。

Arco 的 AI 管理页复用现有 MCP、Agent、Prompt、Skill 和 AgentSpec Console API，
不新增 API 或改变客户端契约。AI 和 Copilot 入口及直接路由分别由本地运行配置 `enableAi` 和
`enableCopilot` 控制，默认均为 `false`，仅接受布尔 `true` 开启；Copilot 仍要求全局管理员身份。
Arco 初始化仅查询命名空间，不读取 Console state、announcement、guide 或 `function_mode`；
管理员身份来自登录响应。展示开关不授权业务操作，后端继续校验真实功能模式、开关与权限。
以后开启 AI/Copilot 时需同时配置前端展示和后端功能开关。
AI 编辑与确认操作保留打开时的 Namespace ID、资源和精确 Version；编辑期间锁定空间并保护未保存修改。
写入口遵守 `writable=false`，服务端仍负责权限、可见性和生命周期校验。
普通发布要求 `reviewed` 和当前 `APPROVED`；强制发布的管理界面入口仅允许全局管理员操作可写资源，
且 Version 为 `reviewing/reviewed`、当前 Pipeline 为 `REJECTED`。历史结果不授权操作。
`reviewing` 存有当前终态结果时可提交以恢复审核状态；`latest` 始终由服务端管理。
Skill 上传界面先预检单 Skill ZIP，明确确认草稿覆盖并阻止批量或未知结果；AgentSpec 编辑整体替换
manifest 和资源映射。Copilot 页只通过 JSON 正文配置既有 DashScope/Qwen 与 Studio 字段，
保留未修改的高级值，遮蔽密钥并确认清空；它是平台设置，不提供模型推理或自动测试调用。
这些页面继续使用 Arco 官方组件；演示数据仅存于浏览器内存，ZIP 上传禁用，不执行模型调用。


Next UI 进入侧栏分组对应页面时必须自动展开该分组；用户仍必须能够手动折叠当前激活的分组，
包括平台管理区域，且不得因此切换当前页面。

生命周期托管的 AI Resource Detail Page 应共享相同的状态和 Version 展示组件。MCP、Skill 和 Prompt
不得分别重复实现启用/禁用、公开/私有、最新、草稿、审核中、待发布或审核拒绝等视觉状态。MCP Detail
从选中的 Online Version 创建新 Draft；只有保留的 MCP Resource 在唯一首个 Draft 删除后不存在任何
Version 时，才展示通用“新建版本”入口。

### 5.1 可选展示配置

以下配置属于部署本地的展示设置，未配置时保持原 UI 行为：

| 配置 | 默认值 | 行为 |
| --- | --- | --- |
| `nacos.server.console-tip.enabled` | `true` | merged 部署中控制 Server context 根路径和首页的控制台提示；`false` 仅在这些提示路径返回空 HTTP 404。 |
| `nacos.server.console-tip.message` | 空 | 非空白文本按原文替换提示，否则继续显示原控制台端口和路径提示。 |
| `nacos.console.brand.name` | 空 | 替换 Next 和 Legacy UI 的浏览器标题及主要产品名称。 |
| `nacos.console.brand.logo` | 空 | 替换主要 UI Logo；只配置名称时使用文字标识。 |
| `nacos.console.brand.favicon` | 空 | 替换 HTML favicon 链接。 |
| `nacos.console.brand.show-version` | `true` | 仅控制 UI 中的产品版本标签。 |

图片配置接受相对 URL、站点根路径或 HTTP(S) URL；忽略协议相对 URL 和其他协议。
相对路径以所选 UI 入口为基准；Console 使用 context path 时，应在图片 URL 中包含该路径。
自定义图片由部署环境提供。

仅在现有 Next/Legacy index HTML 资源中注入经过转义的静态 JSON 展示数据，无需可执行内联脚本或
新增初始化请求，保留现有 Content Security Policy。配置应一致应用到每个 Console 实例，并重启相应进程；
浏览器刷新后加载新展示。

历史 `/console-ui/` 和 `/console-ui/index.html` 入口默认保留原 HTML；配置品牌后，跳转到同一 Console
context path 下选中的 Next/Legacy UI，避免旧资源入口绕过品牌设置。

这些配置不得改变 API 路由、鉴权、响应结构、公开状态字段、健康探针、SDK/gRPC 消息或集群版本元数据。
隐藏 UI 版本标签不会隐藏公开状态 API 中的版本，也不会移除所有具有产品特征的静态资源和文案。

### 5.2 可选 Console 暴露控制

以下配置独立于品牌展示，默认保留原行为，配置后重启 Console 生效：

- `nacos.console.server-state.enabled=true`：关闭时，精确 Console state 路径及规范化等价路径返回
  空 HTTP 404，不进入状态处理器；guide、announcement、健康、认证和业务接口保持原行为。
  关闭对匿名和已认证请求同样生效。原生 Next/Legacy 初始化仍依赖该接口，使用它们时必须保持开启。
- `nacos.console.server-state.minimal=false`：开启后为所有调用方投影已有登录和 UI 能力字段：
  `auth_enabled`、`auth_admin_request`、`login_page_enabled`、`console_ui_enabled`、
  `console_ui_default`、`function_mode`、`ai_enabled`、`copilot_enabled`、`auth_system_type`。
  内置类型的展示值由 `nacos` 映射为 `local`，保留 OIDC 和其他选中类型以维持登录路由；不返回版本、
  端口、启动、存储、容量或未知字段。不得修改上游 Map 或仅凭 token 请求头存在推断认证成功。
- `nacos.console.ui.legacy.enabled=true`：关闭后，`/legacy` 和 `/console-ui` 入口及直接资源返回
  空 HTTP 404，并关闭两个内置旧 Logo `/img/nacos.png`、`/img/logo-2000-390.svg`；
  自定义图片路径保持可用，默认 UI 为 Legacy 时回退到 Next。
- `nacos.console.ui.notices.enabled=true`：关闭后，拒绝 UI 目录下 LICENSE、NOTICE 和
  THIRD_PARTY_NOTICES.md 的 HTTP 下载，发行包中的法律声明和版权信息必须保留。
- `nacos.console.error.details.enabled=true`：关闭后，Console 通用未知资源、方法错误、未处理异常
  分别返回 404、405、500 和中性 Result JSON；完整异常保留在服务端日志，类型化业务、参数校验及
  鉴权错误保持原契约，不覆盖远程 Admin 类型化错误详情。

路径限制覆盖直接请求、内部 forward、context path 和规范化后的等价路径。Next 保持可用；这些
Console 设置不改变 Server/Admin 状态、健康探针、客户端端口或 SDK/HTTP/gRPC 协议。网络来源访问策略由
部署环境实施，不得将未经验证的 forwarded header 当作授权来源。

完整 Server/Admin 状态 HTTP 查询可独立通过 `nacos.server.admin-state.enabled=false` 关闭；它不影响
合并部署中直接调用内部状态服务，也不关闭 liveness/readiness，规则见 [Core 运维规范](../core/core-operations-spec.md)。

Arco 的中性 `storagePrefix` 控制会话、主题和按账号/模式隔离的空间键。可临时配置
`legacyStoragePrefix` 迁移旧数据，新键优先，迁移后删除旧键，退出不得恢复旧会话。迁移配置为公开
信息，应在窗口结束后移除；不迁移时浏览器用户重新登录，SDK 凭据不受影响。
详见 [部署与迁移说明](../../../docs/console-exposure-hardening.md)。

## 6. Handler 与 Proxy 边界

Console Controller 必须通过 proxy 和 handler interface 进行委托，不应把 UI Controller 直接耦合到
某一种部署模式。

当前层次为：

```text
Console Controller
  -> Console Proxy
  -> Console Handler interface
     -> Inner Handler  (merged 部署)
     -> Remote Handler (console 部署)
     -> Noop Handler   (功能禁用)
```

规则：

- controller 代码负责 HTTP 形态、校验入口、UI 请求适配和 `@Secured` 声明；
- proxy 代码负责 UI 工作流编排，并委托给 handler interface；
- inner handler 可以调用本地域服务，因为 `merged` 模式下 Console 和 Nacos Server 共享进程；
- remote handler 必须通过 Maintainer SDK、Admin API 或严格限定的远程 HTTP 转发调用远端
  Nacos Server；
- 功能禁用时应使用 noop handler，让 UI 获得清晰的 unsupported 响应，而不是加载一部分不完整
  的领域实现；
- 即使传输路径不同，handler 实现也必须在不同部署模式下返回相同领域语义。

首期目标是在新版控制台已有正式配置的普通更新和 CAS 更新界面提供可选 `changeMessage`
输入，在历史详情中以纯文本展示；首期不修改旧版控制台。新建和删除流程不提供说明
输入；Beta/灰度和回滚不增加说明输入；不要求历史列表展示，也不提供按说明检索、排序或
索引。后台普通和 CAS 发布 API
对插入和更新采用相同的说明处理，不根据资源是否新建而忽略 API 调用方传入的说明。
说明与配置描述独立，不从配置或历史记录预填。正式发布成功后清空输入，失败时保留输入。
Beta 发布不提交或清空尚未发送的正式发布说明。
适配器未保留该 JSON 属性时，历史详情可不显示说明；数据库持久化故障仍按原规则处理。
合并部署和独立控制台转发必须遵循相同的
[Config 持久化与历史规范](../config/config-persistence-history-spec.md)。

## 7. 独立 Console 部署

在 `console` 部署模式下，Console 是访问一个或多个远端 Nacos Server 节点的管理面网关。

规则：

- 必须先部署不带 Console 的 Server 或 Server 集群；
- Console 必须通过标准 member lookup 机制发现远端 Server member，通常使用 `cluster.conf`
  中的 `ip:port` 记录；
- 远端 Server member 列表变化时，Console 必须重建远端 maintainer client；
- Console 不得在本地持久化 Config、Naming、AI 或 Core 领域数据；
- 远端请求必须使用已配置的 remote server context path；
- 远端操作应优先使用 Maintainer SDK 或 Admin API 契约，而不是依赖私有服务端内部实现；
- 文件导入导出等大 payload 工作流必须保持和对应 UI 工作流一致的鉴权和大小限制。

远端 member lookup 是 Console 进程自己的运维视图，它本身不会改变 Nacos Server 集群成员关系。

## 8. 安全边界

Console 存在三个安全方向：

1. 浏览器或运维人员访问 Console API；
2. 独立 Console 进程访问 Nacos Server；
3. Console 进程访问显式配置或由请求选择的外部系统。

规则：

- 浏览器和运维人员流量必须由 Console 鉴权配置控制，尤其是
  `nacos.core.auth.console.enabled`；
- 修改类 Console API 必须要求对应领域资源或 Console 资源的写权限；
- 只读 Console API 也必须声明读权限，除非它们被明确设计为公开健康检查、静态资源、初始化或
  展示端点；
- 进入 Console 的浏览器请求不得被当作 server identity 请求信任；
- Console API 不得把请求选择的 URL 直接变成不受限制的服务端网络目标。
  `GET /v3/console/ai/mcp/importToolsFromMcp` 默认允许公网目标，并可通过
  `nacos.console.ai.mcp.import.enabled` 关闭；目标解析得到的每一个私网或本地地址都必须命中运维通过
  `nacos.console.ai.mcp.import.allowed-private-addresses` 配置的 IP/CIDR 白名单，endpoint 必须保持为
  已校验 base URL 下的相对地址，非法配置必须按拒绝处理，并且不得跟随重定向；
- 独立 Console 代表已认证运维人员调用 Server 时，必须使用当前鉴权插件声明的标准名称，透传
  identity builder 记录的全部非空请求身份字段；
- 对于明确标记为 `ONLY_IDENTITY` 且需要委托 Server Admin API 的 Console 操作，Console
 在已完成运维人员身份校验后，可以在内部调用中使用配置的 server identity；该例外不得
 将浏览器提供的字段当作 server identity 信任；
- `IdentityContext` 中的传输层派生字段和鉴权结果元数据不得透传；
- 至少透传一个请求身份字段时不得同时携带配置的 server identity，使目标 Server 能够认证该
  运维人员并校验其权限；
- 无可用的非空请求身份字段时，独立 Console 到 Server 的调用在启用 server identity 时必须
  降级使用配置的 server identity；
- `nacos.core.auth.server.identity.key` 和 `nacos.core.auth.server.identity.value` 必须在独立
  Console 和目标 Nacos Server 部署之间保持一致；
- 使用运维人员身份透传时，目标 Server 必须开启 Admin API 鉴权并使用兼容的鉴权插件；
- Console 登录和 token 校验所需的 auth plugin token secret 必须与所选鉴权插件行为保持一致。

独立部署的 Console 必须在开始接收请求前初始化本地鉴权插件运行环境。它对所有可配置鉴权实现
应用 `STATIC > DEFAULT` 配置，以保证共享鉴权基础设施可用，但只为当前选中实现启动插件持有的
运行资源。选中的实现不存在属于启动错误。该 Console 本地生命周期不得启动 Core 插件管理器，
也不得访问由 Server 持有的插件 state、runtime-persisted 配置、local-only override、storage
或集群同步能力。

静态配置刷新可以重新应用声明为 `RUNTIME` 的鉴权字段。鉴权插件选择、token secret 和其他
`RESTART` 字段在 Console 重启前保持启动值。

Console 鉴权属于共享鉴权模型，必须遵循[鉴权规范](../http-api/authorization-spec.md)。

## 9. 功能开关

Console 功能可用性必须遵循 Nacos runtime capability 和 function mode 配置：

- Config console handler 只在 Config 启用时加载；
- Naming console handler 只在 Naming 启用时加载；
- AI console handler 需要 AI function mode 和 AI extension 启用；
- microservice function mode 会开启 Config 和 Naming Console 工作流；
- 禁用功能应通过 noop handler 或隐藏 UI 入口表达，不应加载不兼容的半套领域服务。

功能开关是展示和可用性控制，不得重新定义 Config、Naming 或 AI Registry 的领域模型。

## 10. 错误处理与可观测性

Console 应让 UI 用户能读懂错误，同时保持共享 API 契约：

- v3 JSON Console API 应尽可能使用 `Result<T>` 和共享 API 异常模型；
- 健康检查、静态资源和展示端点可以在明确记录时使用更简单的响应形态；
- 返回给浏览器的错误信息如果可能包含用户可控内容，必须进行转义或清理；
- Console module state 应暴露低基数运维状态，例如 UI 是否开启、默认 UI 版本和 Console
  auth 状态；
- Console 指标和日志不得包含密钥、token、完整凭据或大体积用户载荷。

### 10.1 实验性 AOT / Native 验收

Console 遵循[服务端生命周期规范](../design/foundation-server-lifecycle-env-spec.md)中的
多 Context AOT 契约。该契约不表示所有数据库、插件和业务路径已完成 Native 验证。

- `merged` 的 console context 保留 core parent；`console` 只生成并启动独立 console context，
  不能为了适配 Native 而启动本地域服务或存储。
- 构建产物必须匹配部署类型、function mode 和插件集合；这些结构性选择改变时重新生成。
  远端 Server 地址、端口和运行期凭据不得固化在生成的初始化代码中。
- 普通 JVM 未开启 AOT 时，不得要求生成产物、运行其一致性检查或改变原有 handler 选择。
- Native 验收必须包含 UI 入口及其 JS/CSS 资源、登录、匿名拒绝和真实 Console 业务读写，
  不能以 liveness 或空列表代替功能成功。独立部署还应验证远端 handler 的返回模型和实际操作。
- 普通 JVM 与 Native 的 Console / Server 互通结果应分别记录；合并部署通过不能代替独立部署。
  AI 功能和扩展协议启用时应单独验证，未执行的数据库、集群和业务路径须明确列出。

## 11. 待处理问题

- 明确并文档化哪些 v3 Console health、server state、announcement 和 guide 端点是有意公开的。
- 将遗留 `ConsoleExceptionHandler` 行为与共享 v3 `NacosApiExceptionHandler` 和响应错误规则对齐。
- 判断独立 Console 的远程转发是否应在导入导出等大 payload 路径上完全替换为 Maintainer SDK
  或 Admin API 调用。
- 在 `console` 部署无法解析远端 Server member 时，提供清晰失败信息。
- 当前默认 CORS 策略偏向易部署，需要定义更严格的生产配置建议。
- 判断 `legacy` UI 静态资源和旧 Console 路径的长期兼容边界。
