# 魔兽资料站 PHP 后端

本仓库是 wow-backend 的公开源码副本，供代码审查与小程序接口适配使用。仓库根目录对应后端项目根目录。网站前端、独立管理端工程及小程序源码分别维护。

## 代码入口

- API 路由与入口位于 app/api/route/wow.php 和 app/api/controller/Wow.php。
- app/service/wow/Query.php 负责资料查询，GuideQuery.php 负责已发布攻略，QuestRoute.php 负责阵营任务路线。
- app/admin/controller/Console.php 提供管理功能，GuideBatch.php 与 GuidePublication.php 分别负责批量导入及批量发布。
- 数据库结构参见 database/migrations 与 app/service/wow/Schema.php。

## 本地开发

使用独立开发环境，按 composer.lock 安装 PHP 依赖。根据 .env.example 在本地填写测试配置，使用独立测试库。运行测试前检查 tests 下各脚本的前置条件。不要提交真实配置、站点密钥、凭证或用户数据。小程序对接需单独实现面向已发布数据的接口，原有站点授权凭证只保留在服务端。

## 范围

本仓库没有生产配置、数据快照、数据库备份、上传内容、运行缓存、vendor、打包管理界面、完整静态资源或部署记录。仅保留部分源码测试。导出、构建和安装脚本可能依赖未收录的站点数据、其他工程和构建资源。请勿直接用此仓库覆盖线上目录。
