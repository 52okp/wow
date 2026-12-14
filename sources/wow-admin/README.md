# 管理端旧源码参考

此目录保留仓库整理前的 Vue 源码，VERSION 仅代表归档批次。当前修正版提供编译产物，未提供对应新版 Vue 源码。部署及恢复请使用仓库 backend/public/static/console/，不要用本目录构建产物覆盖该目录，否则可能丢失微信小程序管理功能。



基于 Vben Admin 5.7.0，保留原 MIT 许可。此目录只收录项目使用的 Ant Design Vue 应用和工作区依赖。PHP 后端位于仓库根目录。站点前台及微信小程序独立维护。

- 攻略、任务、批量导入与批量发布等页面位于 apps/web-antd/src/views/wow/。
- PHP 会话和接口适配见 apps/web-antd/src/api/console.ts。
- 开发代理配置见 apps/web-antd/vite.config.ts，联调前指向自己的测试服务，确认路径匹配 PHP 路由。

## 本地构建

使用 Node 24 和 pnpm 10.33.4，在 wow-admin 目录操作。将 apps/web-antd 下的 .env.example、.env.production.example、.env.development.example 分别复制为同目录下的 .env、.env.production、.env.development。自行生成本地存储配置值 VITE_APP_STORE_SECURE_KEY。VITE_ 变量可进入浏览器产物，禁止填入后台授权密钥、数据库密码或其他服务端秘密。

    pnpm install --frozen-lockfile --ignore-scripts --filter @vben/web-antd... --filter @vben/vite-config... --filter @vben/tsconfig...
    pnpm --filter @vben/web-antd... --filter @vben/vite-config... -r --if-present run stub
    pnpm --filter @vben/web-antd run typecheck
    pnpm --filter @vben/web-antd run build

生产输出为 apps/web-antd/dist/，示例公共路径为 /static/console/。仓库未收录自动部署脚本、实际运行配置、其他 UI 框架示例、开发机联调脚本和编译输出。请在独立环境构建和验证，勿将整个源码目录上传到网站公开目录。
