# 拾味 · 账号版

从手边的食材里，拾得日常好味。当前版本 0.4.0：React + TypeScript + Vite 网页，使用 GitHub Pages + Supabase。

**注册 / 登录后使用。食材、收藏、偏好和做饭记录由服务端按账号保存，不再存入浏览器 IndexedDB 或 localStorage。** 浏览器只持有页面展示所需的内存数据；身份 session 由 Supabase SDK 管理。旧的本机数据库不会自动读取或删除；已有 JSON 备份可登录后导入当前账号。

## 默认部署：GitHub Pages + Supabase

沿用这个账号现有项目的方案：与 **杯记 cup-ledger** 一样，由 GitHub Actions 发布网页到 GitHub Pages，Supabase 提供邮箱登录和云端数据。不需要单独租 Node.js 服务器。Folio 的公开版也使用 Pages，但没有云端业务数据；拾味保留用户要求的登录模式。

- 代码仓库：[MCarpediem/fridge-menu](https://github.com/MCarpediem/fridge-menu)
- 在线地址：[拾味](https://mcarpediem.github.io/fridge-menu/)
- 云端脚本：[supabase/schema.sql](./supabase/schema.sql)
- 完整步骤：[Pages + Supabase 部署](./supabase/README.md)

网页已通过 GitHub Actions 发布，Supabase 独立数据表与邮箱回跳地址已配置。线上邮箱登录入口、页面刷新、320px 布局、云端认证连接、匿名数据拒绝均已检查；真实邮箱验证和个人数据跨设备使用由用户登录后完成。初次部署与完整 CI 都通过，见 [部署记录](https://github.com/MCarpediem/fridge-menu/actions/runs/51121990121) 和 [CI 记录](https://github.com/MCarpediem/fridge-menu/actions/runs/51121990156)。

## 本地启动

需要 Node.js 24。复制 `.env.example` 为 `.env.local`，填写 Supabase 的 Project URL 和 publishable/anon key，运行：

```sh
npm ci
npm run dev
```

打开 `http://127.0.0.1:5173/fridge-menu/`，用邮箱注册 / 登录。若启用邮箱确认，先点击收到的验证链接。

食材、收藏、偏好、整餐记录保存在 Supabase 独立表，仍不使用浏览器数据库持久保存业务数据。两个应用共用 Supabase 身份项目时，拾味不会修改杯记的数据。

如确实需要原 Node.js + SQLite 自托管版本，运行 `npm run dev:local`；该版本是备选方案，不是 Pages 站点的依赖。参阅 [自托管说明](./deploy/README.md)。

## 账号和数据行为

- 每个账号独立保存粗略食材、精细库存、收藏、计划和完成记录。登录相同账号后可在其他设备继续。
- 同一浏览器标签页通过事件通知同步；跨设备定期检查并在页面重新聚焦时刷新。
- 并发更新使用服务端版本检查；旧版本不会直接覆盖其他设备的数据，会提示核对后重试。
- 所有写入经服务器验证并持久化后才确认成功。离线 / 网络失败不会假装保存成功。
- 退出或会话失效时清除当前页面的账号内存状态；服务端数据不删除。
- 「账号数据与备份」支持导出当前服务器最新 JSON、校验预览后全量替换导入、二次确认清空当前账号业务数据。
- 邮箱密码只发送到 Supabase 身份服务，不写入应用业务快照；正式网页使用 HTTPS。

## 菜谱功能

- **粗略菜谱**：只点选食材名称，组合最多三套整餐，每套通常两三道菜；固定米面成餐菜也可单道推荐。不会把几种鸡蛋做法拼成一餐。
- 显示整餐已用 / 未用食材、缺料、葱姜蒜与调料、主食情况，支持换一组、查看每道原文、整餐收藏与做饭记录。
- **菜谱库**：312 道 HowToCook 来源菜谱，按菜名、别名、食材和分类搜索，保留具体配料、步骤、原文用量参考和固定版本链接。
- **精细菜谱**：100 项标准食材，62 道开发配方；支持批次库存、克 / 特定单位、计划日期、热量、人数、时间、忌口与厨具筛选。
- **菌菇选择**：鲜香菇、口蘑、金针菇、平菇、杏鲍菇、蟹味菇、白玉菇、海鲜菇、鲜茶树菇、干香菇。首页可直接点选，也支持搜索“蘑菇”“菌菇”；不同品种和干鲜状态分开记录。
- 完成做饭前确认实际用量、补买量、未知库存处理及批次分配。服务器事务保证不负库存，重复完成不重复扣减，撤销按增量恢复。
- 精细缺口页显示具体缺少什么，支持「换一套」「不用咖喱」和将现有库存名称带入粗略整餐。
- 豆角可选择四季豆或长豆角（豇豆）；旧自定义名称可以确认映射，保留原数量和日期。

精细配方、能量与时间仍为待审核的开发数据，不是正式营养建议。正式发布门槛 `npm run validate:release` 保持开启。来源说明见 [第三方内容](./THIRD_PARTY_NOTICES.md)，菜谱检索原理见 [检索方案](./菜谱检索方案.md)。

## 验证

```sh
npm run typecheck
npm run validate:catalog
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

测试覆盖注册、登录、错误密码、账号隔离、跨设备读取、并发冲突、退出、修改密码、服务重启恢复、来源校验、做饭事务和原有菜谱操作；另验证 Supabase RLS、原子保存和 Pages 云端接口。浏览器测试使用独立内存服务端数据库，不接触实际账号文件。结果见 [验收记录](./验收记录.md)。当前环境未安装 Docker，因此未声称实际运行了容器或公网 TLS。

原始 [产品 PRD](./产品PRD.md) 和 [技术 PRD](./技术PRD.md) 保留，其中本机存储与无登录部分已由本次用户要求改为账号模式。
