# 后端部署目录

网站运行目录指向 public/。管理端编译产物已位于 public/static/console/。部署时保留原站 .env、install.lock、上传内容、运行目录和数据库。仓库不含生产配置或用户数据，不能用 Git 克隆替换正在运行的站点。程序版本见 VERSION，新安装版本由 FreshInstall 设置，已安装站点读取自己的 APP_VERSION。详见仓库根目录 README.md。
