# 可选：自托管 Node.js 账号版

**默认发布已改为 GitHub Pages + Supabase，与杯记一致。** 常规上线请参阅 [supabase/README.md](../supabase/README.md)，不需要下面的服务器。本文仅保留可选自托管版本；浏览器构建需设置 `VITE_ACCOUNT_PROVIDER=local-api`。

账号版需要持续运行的 Node.js 后端和持久化磁盘，不能只部署到 GitHub Pages。前后端由同一个域名提供服务；浏览器不保存业务数据库。

## 准备条件

- 一台可运行 Docker Compose 的服务器，开放 80 / 443 端口。
- 一个域名，DNS A / AAAA 记录指向该服务器。
- 持久化存储及服务器备份位置。

项目目录中的 `compose.yml`、`Dockerfile` 和 `deploy/Caddyfile` 已配置前后端、SQLite 数据卷及 HTTPS 反向代理。Caddy 使用实际域名申请证书，不要使用示例域名启动正式服务。

## 启动

```sh
cp .env.example .env
# 将 .env 中 DOMAIN 改为真实域名
docker compose up -d --build
docker compose logs --tail=100 app caddy
```

访问 `https://你的域名/fridge-menu/`，注册用户名和密码。首个用户没有特殊管理员权限；每个账号只能访问自己的数据。若仅供家人使用，可先注册所需账号，再将 `ALLOW_REGISTRATION=false` 并重新启动 app 服务。

公开发布前仍需完成精细配方和营养数据审核。当前界面明确标注开发估值；部署配置不会把未经审核的数据升级为可信营养数据。

## 数据与迁移

- `app-data` 卷保存账号、密码散列、登录会话、库存、收藏和历史。必须保留该卷；删除卷会删除所有账号数据。
- 多设备登录同一个账号即可读取服务端数据。页面在重新聚焦、定期检查以及每次保存后同步；并发旧版本写入会被拒绝并刷新，避免覆盖另一台设备的数据。
- 密码使用 Node.js 标准 scrypt 进行加盐散列，登录会话为服务端校验的随机 token。正式 HTTPS Cookie 使用 `Secure`、`HttpOnly`、`SameSite=Lax` 和 `__Host-` 前缀。
- 不自动读取旧版浏览器数据库。已有 JSON 备份可在登录后由「账号数据与备份」预览、确认导入，仅影响当前账号。
- 当前支持修改密码（撤销其他会话），未接入邮箱、短信或自助忘记密码。请保存好密码。

## 备份与更新

用户可导出自己的 JSON 备份；它不包含密码和登录会话。服务器管理者另需定期备份完整 SQLite 数据库，保护备份访问权限。

可在计划维护窗口停止 app，备份完整卷后再启动，避免复制正在写入的 SQLite 主文件而遗漏 WAL：

```sh
docker compose stop app
# 使用服务器的备份工具备份 app-data 卷，含 SQLite 主文件及现存 WAL 文件。
docker compose start app
```

更新应用：先备份，再 `docker compose up -d --build`。不使用 `docker compose down -v` 更新，那会删除持久化数据。

## 原生 Node.js 运行

如果已有 HTTPS 反向代理，可使用 Node.js 24：

```sh
npm ci
npm run build
NODE_ENV=production APP_ORIGIN=https://你的域名 DATA_PATH=/var/lib/shiwei/shiwei.sqlite npm start
```

确保应用进程可写 `DATA_PATH` 所在目录，通过服务管理器保持运行。反向代理将同一域名的 `/api/*` 和 `/fridge-menu/*` 转发到该应用；不要把密码或业务接口放在公开 HTTP 连接上。生产模式没有配置 HTTPS `APP_ORIGIN` 时会拒绝启动。

## 当前部署状态

此仓库提供可运行的账号后端、数据库及部署文件，**尚未创建公网服务器、绑定域名或发布公网地址**。需要实际服务器和域名才能执行最终部署。
