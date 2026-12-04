<!--
Copyright 1999-2026 Alibaba Group Holding Ltd.
Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, software
is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND.
See the License for the specific language governing permissions and limitations.
-->

# CF Server 3.3.1 合并说明

本次合入官方 `3.3.1` 标签（`a82b95acd`），不包含标签之后的 develop 提交。

主要更新包括配置通知的命名空间隔离、HTTP 响应字节保留、锁 gRPC 鉴权、
Raft 指标、Istio 首次注册、MCP 协议回退，以及 Spring Boot 4.0.9。

## 保留的定制

- 使用 Arco 控制台，保留登录失效提示及页面异常恢复。
- 继续删除 Legacy 控制台，保留状态信息和法律声明下载的 HTTP 屏蔽配置。
- 官方重建的 Next 静态资源与本分支冲突时保留本分支完整资源树；实际发布使用 Arco 重建资源。
- 保留达梦插件、JDBC URL 类型判断、自动建表、Shell 配置导入和启动导入。
- 默认嵌入式数据库仍为 Derby。新增 H2 为官方可选功能，本次不启用或加入统一镜像支持范围。
- 浏览器图标更新为蓝色节点拓扑图形，打包入口使用内容摘要作为图标缓存版本。

## 升级注意事项

锁 gRPC 操作现在要求认证和 LOCK 写权限；使用锁的客户端需要确认授权。
构建必须使用 `'-Prelease-nacos,!dev'`，避免 Derby 重复打包导致启动失败。
JAR 与外置插件需成套升级，禁止同时装载同一插件的 3.3.0 和 3.3.1 JAR。
升级前备份 JAR、插件、配置及停机后的数据目录，并核对升级后业务配置和实例。

本次服务器交付为 JAR 部署升级，不会自动替换已有 Harbor 镜像标签。
已发布镜像仍以各自构建提交为准。

## 验证范围

- 后端完整 release 构建；受影响 Java 测试 412 项，HTTP 集成测试 61 项。
- Arco 测试 123 项、lint、TypeScript 与生产构建；静态打包测试 4 项。
- Shell 单文件/ZIP 导入测试 16 项，建表解析/校验 6 组。
- Derby 实际启动与重启后配置保留；Java 8 / Nacos SDK 2.2.3 配置监听及服务注册发现。

本次未执行 MySQL、PostgreSQL、达梦真实数据库的完整兼容矩阵；相应定制代码未被官方修改。
