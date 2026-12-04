<!--
Copyright 1999-2026 Alibaba Group Holding Ltd.
Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, software
is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND.
See the License for the specific language governing permissions and limitations.
-->

# CF Server 控制台访问路径

当前入口为 `http://172.16.22.149:18090/control/#/overview`。
控制台根路径直接返回页面，不再将浏览器地址跳转到 `/next/`。
旧 `/control/next/` 和 `/control/next/index.html` 链接会跳转到 `/control/`，
浏览器保留 `#/configs` 等 hash 页面位置。

`/control` 由服务器 `/opt/nacos/conf/application.properties` 中的
`nacos.console.contextPath` 决定。修改时还需同步打包时的前端 API base 和品牌图标 URL。
`#/overview` 等路径仍由前端 HashRouter 管理。

JAR 内部继续保留 `static/next/` 资源目录，避免大范围打包迁移。
对外仅为页面资源增加根路径映射，不对 API 使用全路径回退；不存在的 API 继续返回错误。
Legacy、完整状态查询和声明下载的屏蔽策略保持生效，根路径声明文件也受保护。

## 配置内容格式化

编辑配置时，点击内容编辑区右上方“格式化”，或按 `Alt/Option + Shift + F`。
支持 YAML、JSON、HTML；其他格式的按钮会禁用。格式化不会自动发布，可以使用
`Ctrl/Cmd + Z` 撤销，确认内容后仍需点击“发布配置”。YAML 格式化保留注释、锚点和多行内容，
语法错误时提示并保留原文。首次 YAML 格式化按需加载组件，期间发生的新编辑不会被覆盖。
