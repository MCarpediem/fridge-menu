# GitHub Pages + Supabase 部署

默认方案与 [杯记 cup-ledger](https://github.com/MCarpediem/cup-ledger) 一致：GitHub Actions 构建静态网页，GitHub Pages 提供 HTTPS，Supabase 提供邮箱注册、登录和 PostgreSQL 云数据。无需租单独 Node.js 服务器。

## 1. 云端建表

打开你已有 Supabase 项目的 SQL Editor，新建查询，将本目录 [schema.sql](./schema.sql) 全部复制进去并运行。

- `shiwei_snapshots` 保存每个用户的食材、偏好、收藏与历史。
- 表开启 RLS，用户只能读取 `auth.uid()` 对应行。
- `save_shiwei_snapshot` 在服务端绑定当前用户，按 revision 原子保存；另一个设备已更新时返回冲突，避免覆盖。
- 所有名称都带 `shiwei`，不修改杯记的 `ledger_snapshots`，两个应用可以共用身份项目并隔离业务数据。
- 应用自己的步骤和用量逻辑仍在浏览器运行；保存最终快照时由 PostgreSQL 执行所有权和版本校验。

当前使用的同一云项目，SQL Editor 入口：

[打开 SQL Editor](https://supabase.com/dashboard/project/evzmvldmpaiqrwiwigor/sql/new)

运行成功一般显示 `Success. No rows returned`。

## 2. 邮箱回跳地址

在 Supabase → Authentication → URL Configuration 的 **Redirect URLs** 添加：

```text
https://mcarpediem.github.io/fridge-menu/
http://127.0.0.1:5173/fridge-menu/
```

这是与杯记共用的项目：**保留杯记原来的 Site URL 和已有回跳地址，不要覆盖或删除。** 拾味注册时会显式传入自己的回跳地址。若开启邮箱确认，用户需点击收到的确认邮件，再回来登录。

## 3. GitHub 配置

仓库：`MCarpediem/fridge-menu`。

仓库 Settings → Secrets and variables → Actions，添加以下两个 Repository secrets（命名与杯记一致）：

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

使用公开的 publishable/anon key，**不能使用 service role/secret key**。这两个参数会进入前端构建，其安全隔离依靠 Supabase 身份与 RLS，而非隐藏客户端 key。

在 Settings → Pages 将 Source 设为 **GitHub Actions**。推送 main 后，`.github/workflows/deploy-pages.yml` 构建并发布。

已发布网址：`https://mcarpediem.github.io/fridge-menu/`。首次 Actions 部署成功，公开页面已返回 HTTP 200。

## 4. 本地开发

复制 `.env.example` 为 `.env.local`，填写同样的 Supabase 公共参数后运行：

```sh
npm ci
npm run dev
```

不用启动 `server/index.ts`。如要验证可选的原 Node.js 后端，运行 `npm run dev:local`。

## 5. 数据与验证边界

食材等业务数据保存在 Supabase，网页仅保留内存副本，不回退到本机库存。登录 session 由 Supabase SDK 管理；浏览器存储不可用时只影响登录记忆，不会把业务数据切换成本地保存。

脚本已在 PostgreSQL 兼容引擎中验证 RLS、匿名拒绝、版本冲突和幂等；浏览器模拟云端接口验证登录、保存、刷新及邮箱确认。用户已在真实项目执行 SQL 并添加回跳地址；线上认证服务返回 200、匿名读取拾味表被拒绝（401）。不代替用户真实邮箱验证和两个实际设备登录后的使用验收。
