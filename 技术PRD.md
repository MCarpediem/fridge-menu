# 今天吃什么 · 技术 PRD

版本：v1.0（待实现）  
关联文档：[产品 PRD](./产品PRD.md)  
目标：实现可通过 GitHub Actions 发布至 GitHub Pages 的纯前端应用。

## 1. 架构决策

采用 React + TypeScript + Vite，浏览器通过 Dexie 使用 IndexedDB。推荐、热量、时间计算均在本地运行，菜谱与标准食材随构建发布，无运行时后端、数据库服务器或 API Key。

与参考项目保持相同发布方式，但不复制其云同步、OCR 或模型调用依赖。首版使用 HashRouter，避免 Pages 对应用内部路径缺少服务端回退的问题。

```text
GitHub main → Actions 校验/测试/构建 → dist → GitHub Pages
                                               ↓
浏览器：React 页面 → 应用服务 → 纯函数领域计算
                         ↓             ↑
                    IndexedDB      内置食材/菜谱
```

GitHub Pages 只托管构建产物。库存和历史存在用户浏览器，GitHub 仓库不充当用户数据库。

## 2. 技术选型

| 层 | 选择 | 目的 |
| --- | --- | --- |
| UI | React、TypeScript strict | 页面与类型约束 |
| 构建 | Vite、npm lockfile | 静态资源与可复现安装 |
| 路由 | React Router HashRouter | Pages 子路径及详情刷新 |
| 数据 | Dexie、IndexedDB | 库存、偏好、快照、事务 |
| 运行时校验 | Zod 或等价 schema 工具，实施时固定其一 | 内置数据、导入文件、表单校验 |
| 样式 | CSS Modules + CSS variables | 移动端布局与基础设计变量 |
| 图标 | lucide-react 按需引入 | 少量通用图标 |
| 单测 | Vitest、fake-indexeddb | 计算与数据库行为 |
| 浏览器测试 | Playwright Chromium / WebKit | 主流程与手机视口 |

Node.js 使用 24 LTS 系列，在实施时核对依赖兼容并固定开发与 CI 主版本；具体依赖版本通过初始化时安装验证和 package-lock.json 固定。本文不把未安装验证的依赖组合描述为已经可运行。

不引入全局状态库、SSR 或微服务。跨页面业务数据来自 IndexedDB，表单草稿使用组件状态，推荐条件快照随结果保存。

## 3. 建议目录

```text
.github/workflows/ci.yml
.github/workflows/deploy-pages.yml
public/
src/
  app/                 路由、布局、错误边界
  pages/               推荐、库存、收藏、设置、详情
  components/          食材选择、条件表单、菜单卡
  domain/              类型、单位、热量、时间、匹配、推荐
  data/                食材、菜谱、营养来源与 schema
  db/                  Dexie schema、迁移、事务
  services/            推荐、计划、完成、备份
  styles/              变量、全局样式
tests/
  unit/
  integration/
  e2e/
scripts/validate-catalog.ts
产品PRD.md
技术PRD.md
README.md
```

## 4. 数据模型与存储

### 4.1 静态标准数据

食材记录至少包含：

```ts
type Ingredient = {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  state: 'raw' | 'cooked' | 'readyToEat';
  kcalPer100g: number | null;
  nutritionSourceId: string | null;
  // 所有数值为可食部，换算值需有来源或明确的估算标记。
  unitConversions: Array<{
    unit: string;
    grams: number;
    estimated: boolean;
  }>;
  allergenTags: string[];
  containsIngredientIds: string[];
};
```

标准 ID 稳定；同名不同生熟状态使用不同 ID。复合食材维护包含关系，构建时禁止循环引用。没有营养值使用 null，不使用 0 代替。

菜谱字段：id、revision、name、role、baseServings、minServings、maxServings、ingredients、steps、stages、requiredEquipment、reviewStatus、provenance。

- role：completeMeal / staple / protein / vegetable / soup。
- ingredients：ingredientId、gramsAtBaseServings、optional、默认是否启用。
- steps：步骤 ID、内容、关联阶段 ID。
- stages：时长、前置依赖、占用人员和设备、随份量变化规则。
- provenance：做法来源或原创声明、营养来源引用、审核记录和更新时间。
- 单菜成餐必须由 completeMeal 标记；不能仅凭标题推断。

营养来源表保存机构／出版物、名称、版本、链接或书目信息、访问日期、计量状态、许可说明。首版优先采用有明确使用许可的数据及原创做法描述；来源选择与数值审核属于发布前工作，不在本文虚构已核验数据。

### 4.2 用户动态数据

| 表 | 主键与重要字段 | 规则 |
| --- | --- | --- |
| inventoryLots | id、ingredientId/customName、quantityGrams、plannedUseDate、revision | quantityGrams 可空，非空需 ≥0；按批次存储 |
| settings | 固定 id、人数、热量、时间、设备、排除项、常备调料 | 区分 null 不限与实际数值 |
| mealPlans | id、status、snapshot、conditions、catalogVersion | planned / completed / cancelled |
| favorites | id、recipeIds、servings、createdAt | 组合去重，不代替历史快照 |
| inventoryOperations | id、planId、kind、changes、reversalOf | 扣减与撤销凭证，幂等键唯一 |
| meta | key、value | schemaVersion、dataEpoch 等 |

quantityGrams 使用可空数值；克数最多保留一位小数，不同批次统一标准食材 ID 后求和。自定义未映射食材仅记录，不自动推断营养和别名。

日期只存 YYYY-MM-DD，按本地日期解释，避免 UTC 转换导致使用日期偏移。审计时间存 ISO 时间戳。

初版使用独立数据库名 fridge-menu-db。由于同一 GitHub 用户的 Pages 项目共享 origin，不能使用通用数据库名或假设仓库路径具有数据隔离能力。该命名可避免意外冲突，但不能提供同源脚本安全隔离。

## 5. 输入与标准化

1. 用餐人数必须为 1–6 的整数。
2. 自定义热量上下界为有限正数，最小值 ≤ 最大值；输入防错范围为 1–10000 千卡，不作为营养建议。不限存 null。
3. 时间上限为 1–240 的整数分钟，或 null 表示不限。
4. 库存数量为未知或 0–1000000 克的有限值；拒绝 NaN、Infinity、负数、空串伪零。
5. 按标准 ID 匹配。名称搜索支持规范化空白和内置别名，但不自动把近义食材视为可替换。
6. 单位转换只允许该食材已定义的换算，不能把所有“个”统一成固定克数。
7. 任意用户文本都作为文本渲染，不执行 HTML；导入内容采用字段白名单和长度限制。

## 6. 热量与份量计算

```text
人数倍率 = 用餐人数 / 菜谱基准人数
食材需求克数 = 基准克数 × 人数倍率
食材能量 = 需求克数 × kcalPer100g / 100
整餐能量 = 所有启用食材能量之和
每人能量 = 整餐能量 / 用餐人数
```

- 包含食用油、糖及其他有热量的调料。首版按配方投入量估算，不默认扣除剩油或蒸发带来的重量变化。
- 油按克录入；毫升换克需要该食材的明确密度换算。
- 生米与熟米饭独立计算；使用生米必须存在对应的煮饭步骤与用时。
- 首版不自动缩放超出 minServings/maxServings 的菜谱。大份量需要分批时，菜谱阶段必须描述批次数；不把用时机械地按人数线性缩放。
- 可选配料未开启时不进入库存、热量与过敏原计算；开启后重新校验整餐。
- 计算过程保留原精度，热量比较使用极小数值容差处理浮点误差，不放宽产品范围；界面取整，克数展示一位小数。
- 任一必需营养值缺失，整餐热量状态为 incomplete，已知部分可供详情说明，但不能作为完整热量筛选。

固定算例仅用于计算测试：假设鸡蛋 150 kcal/100g，番茄 20 kcal/100g，油 900 kcal/100g；100g 鸡蛋＋200g 番茄＋10g 油=280 kcal。此处是假设测试常量，禁止直接当作发布营养数据。

## 7. 库存匹配

1. 将整餐所有启用食材按 ingredientId 聚合。
2. 排除用户计划使用日期已过的批次，再汇总可用数量。
3. 区分 absent、insufficient、sufficient、unknown 四种状态。
4. 有未知量批次且已知量不够时为 unknown；不能因为未知直接判断足够或确定缺量。
5. 常备调料“默认有”相当于存在未知数量，不减少其配方用量或能量。
6. 只用现有食材排除 absent 和 insufficient；unknown 保留并要求确认。
7. 允许补买时按 absent/insufficient 的标准 ID 去重计数；输出合并克数。unknown 单列待核对，不伪造缺少量。

默认优先从计划使用日期更早的批次扣减，无日期批次最后；用户可以在完成确认页调整分配。过日期批次需要用户修改日期或明确重新纳入后才可使用。

## 8. 整餐时间调度

不能只用各菜用时最大值，也不能不加说明地允许无限并行。

首版建模为一位操作者，设备默认一口炒锅／一个灶位，其他设备由用户启用；每道菜为带依赖的阶段 DAG。阶段包括备菜、加热、烹饪、静置及必要清理／切换。

- 阶段声明占用 cook、burner、wok、riceCooker、oven 等资源；资源有明确容量。
- 主动操作占 cook，被动煮饭、焖煮可释放 cook，但持续占对应设备。
- 按稳定拓扑顺序逐一将阶段放入最早可用资源时隙；同优先级按菜谱 ID、阶段 ID 排序，使结果可复现。
- 两阶段即使属于不同菜，也只有资源不冲突且依赖满足时才能并行。
- 时长由菜谱审核的固定、按份、按批规则产生；所需锅容量等无法满足时排除该方案。
- 整餐耗时为最后一个阶段结束时刻，向上取整到分钟；结果携带相同调度生成的做饭顺序。

该算法产生保守可执行计划，不承诺数学最短时间。因此可能漏掉理论上可更快完成的组合，但不得低报已生成计划的用时。时长仍受手法和设备影响，用户界面显示估算。

## 9. 推荐算法

### 9.1 菜单模板

- 一道 completeMeal。
- 一道 staple + 一道 protein。
- 一道 staple + 一道 protein + 一道 vegetable。
- 一道 staple + 一道 vegetable + 一道蛋豆类 protein。
- 一道 completeMeal + 一道 vegetable 或 soup。

菜单不强制每天含肉；蛋豆类按菜谱标签识别。首版不独立推荐缺少成餐结构的纯汤组合。最多三道菜，主食计入一道。

### 9.2 候选流程

1. 读取库存、设置、菜谱版本快照。
2. 排除未审核、份数不支持、忌口、过敏标签、厨具不匹配项。
3. 为当前人数计算食材、营养及阶段，按角色建立候选集。
4. 按模板惰性枚举组合；不重复菜谱，不穷举任意菜谱集合。
5. 整餐合并库存、计算完整热量及资源调度时间，执行硬约束。
6. 为可行菜单评分并去重，最多选三套；优先保证可行，再考虑差异性。
7. 返回菜单快照、可解释原因、条件快照与 dataEpoch。

60 道菜谱规模优先保留完整枚举，使用营养和缺料的早期剪枝；不随意只取前几道菜导致假无解。规模扩大后再基于测量引入 Worker 或有界搜索，并明确是否影响完整性。

### 9.3 排序

硬约束先于评分。评分因子统一归一化到 0–1：

```text
score = 0.35 × 已有食材覆盖率
      + 0.25 × 临近使用日期食材利用率
      + 0.20 × 省时分
      + 0.10 × 接近热量区间中心分
      + 0.10 × 最近少吃分
```

- 覆盖率与利用率按非调料需求重量计算，避免盐油主导分数；临近期定义为本地今天至未来 2 天。
- 没有临近食材时该因子为 0；选择热量不限或热量不完整时中心分为 0。
- 省时分使用 `1 - min(整餐分钟/120, 1)`；不影响时间上限判断。
- 最近少吃分依据最近 7 个本地自然日的完成记录；无记录时为 1。
- 三套结果尽量存在至少一道不同的非主食菜；不足时按实际数量返回。
- 同分按稳定菜单 ID 排序；“再推荐”从剩余可行集合取下一组，耗尽后提示已展示全部。
- 推荐原因从实际因子生成，不使用无依据的“营养均衡”“最健康”等标签。

换菜锁定未替换菜谱，再运行相同约束和调度；无候选时保留原方案。

### 9.4 无解诊断

记录各约束的排除计数，允许重叠，并基于最接近条件的菜单解释具体缺料、超时或热量差。合格结果和备选采用不同类型字段，备选按钮必须先触发条件修改与重算。

## 10. 应用服务与事务

```ts
recommendMeals(input: RecommendationInput): RecommendationResult;
replaceDish(input: ReplaceDishInput): RecommendationResult;
createPlan(snapshot: MenuSnapshot): Promise<MealPlan>;
completeMeal(input: CompleteMealInput): Promise<CompletionReceipt>;
undoCompletion(operationId: string): Promise<void>;
exportBackup(): Promise<Blob>;
importBackup(file: File): Promise<ImportPreview>;
```

以上是本地 TypeScript 接口，不是服务端 HTTP API。

完成操作在单个 IndexedDB 读写事务中：读取计划状态 → 比较库存 revision → 校验实际用量 → 更新批次 → 写入唯一完成凭证 → 更新计划状态及快照 → 增加 dataEpoch。

- operation 的幂等键绑定 planId 的完成动作，重复提交返回原凭证。
- 多标签页完成同一计划由事务与唯一约束防止重复扣减；其他标签页通过数据库响应式查询或 BroadcastChannel 更新。
- 库存已变化时要求重新核对，不覆盖最新值；撤销通过原操作的增量反向写入，不恢复旧版全库快照。
- 同一凭证只能撤销一次。批次已删除时根据凭证恢复批次，需提示；未知量的状态修改通过 revision 检查，冲突需用户选择保留现状或手动恢复。
- 完成后再次做同一菜单需新建计划，不能复用已完成计划的扣减凭证。
- 写入失败保留表单，显示可重试状态；完成按钮禁用期间不阻止数据库层幂等检查。
- 历史展示保留最近 30 条；清理时保留仍与库存操作关联的最小凭证，防止破坏撤销与幂等行为。备份涵盖这些凭证。

## 11. 备份、迁移与异常

导出 JSON 包含 applicationId、formatVersion、catalogVersion、exportedAt、各业务表。快照须包含历史菜名、用量、能量与步骤，避免升级后丢失当时内容。

- 文件上限 10 MB，总记录上限 20000；导入前校验结构、数值、引用、ID 唯一性和版本。
- importBackup 先解析并返回预览，用户确认后另行执行 replaceBackup；解析阶段绝不写数据库。
- 全量替换在一个事务内完成；导入失败自动回滚，原数据库保持完整。
- 遇到旧格式执行已测试的迁移；未来版本拒绝导入，不猜测字段含义。
- 备份中的未知标准食材转为待映射库存；历史快照仍可阅读，当前推荐不自动匹配。
- 数据库升级通过 Dexie version 迁移；失败显示恢复说明和可用备份入口，不自动删库。
- 无可用 IndexedDB 或配额不足时明确不可保存，可提供临时使用；每次进入均提示临时状态，不能承诺刷新后恢复。
- 提供导出与存储使用量查看，不要求浏览器永久保留数据。

## 12. 路由、加载与离线

路由建议：`/#/`、`/#/inventory`、`/#/favorites`、`/#/settings`、`/#/plans/:id`，发布时自然带仓库前缀，例如 `/fridge-menu/#/inventory`。

- Vite base 由 VITE_BASE 设置为 `/fridge-menu/`；用户站点仓库可设为 `/`。
- 图片等 URL 使用 import 或 `import.meta.env.BASE_URL`，禁止硬编码根目录 `/assets/...`。
- 首版核心模块和食材菜谱数据在进入可操作状态前完整加载；菜谱也可缓存到内存。确认准备完成后才显示“可离线操作”。
- 首版不注册 Service Worker，不保证关闭后离线打开。以后添加 PWA 时需定义缓存版本、更新提示和回滚策略。
- 路由不存在或计划已删除时提供回首页入口，不能白屏。

## 13. 安全与部署边界

- 不存储平台密钥，不把用户库存提交到仓库、URL 或控制台日志。
- 首版生产环境不发起模型、分析或广告请求；字体与必要资源随站点构建或使用系统字体。
- Pages 同源其他项目的脚本可能访问同源存储；需要更强隔离时使用独立域名，不声称路径隔离等同安全隔离。
- 自定义食材名与导入文本使用 React 文本节点，禁止未经清洗的 dangerouslySetInnerHTML。
- 依赖锁定并审查更新；公开仓库中的任何 VITE_* 值都会进入客户端，不用于保存服务端秘密。
- 未来 AI 功能需单独解决供应商、浏览器跨域、凭据、费用、数据发送范围；Pages 本身不提供模型代理。首版不预留公共 Key。

## 14. CI 与 GitHub Pages

推荐分为 PR 检查与 main 部署两个工作流。

PR 检查执行：

```text
npm ci
npm run validate:catalog
npm run typecheck
npm run test
npm run build
npm run test:e2e
```

这些为实施时应提供的脚本约定，本次文档交付尚未创建 package.json。浏览器测试在 CI 安装对应浏览器依赖，并使用独立上下文与测试数据库。

main 部署在相同检查通过后：

1. actions/checkout。
2. actions/setup-node，Node 24，启用 npm 缓存。
3. npm ci、内容校验、类型、单测、带仓库 base 的构建、浏览器测试。
4. actions/configure-pages。
5. actions/upload-pages-artifact 上传 dist。
6. actions/deploy-pages 发布。

工作流采用部署时核实兼容的官方 Action 版本，并尽量固定提交 SHA。权限限定 contents: read、pages: write、id-token: write，部署 job 使用 github-pages environment；PR 检查不授予部署权限。通过 concurrency 避免同时部署，采用 main 最新通过检查的构建。

仓库 Settings → Pages → Source 选择 GitHub Actions；首次公开发布前确认内容可公开。首版不需要 Repository Secrets。预计地址仅为规划地址，发布后记录 Actions 返回的真实 page_url。

HashRouter 无需生成模拟服务端回退的 404.html。所有应用导航使用带 hash 的地址，不能向用户生成 `/fridge-menu/inventory` 形式的链接。

生产验证应以 `/fridge-menu/` 为 base 构建并预览，实际打开首页、深层 hash 链接与刷新，检查资源、库存持久化及无后端依赖；不能只验证 Vite 开发根路径。

部署后做线上冒烟检查。失败时通过回退代码并重新执行部署恢复上一个可用版本；应用回退不能依赖不可逆数据库迁移，迁移前需设计兼容与备份。

## 15. 测试与发布门槛

| 层级 | 必测内容 |
| --- | --- |
| 内容校验 | ≥80 食材、≥60 审核菜谱，ID/引用/来源完整，生熟状态，阶段 DAG 无环、资源合法、人数范围有效 |
| 计算单测 | 人数缩放、主食与油、未知与零、边界与舍入、生熟不混算、单位换算 |
| 推荐单测 | 共享食材合并、缺料去重、未知数量、忌口复合项、设备排除、无解、换菜整体复算 |
| 调度单测 | 单锅串行、煮饭并行、操作者冲突、分批制作、时限边界、阶段顺序与显示一致 |
| 数据集成 | 保存刷新、事务回滚、重复完成、并发 revision、撤销、备份替换、迁移失败 |
| 浏览器流程 | 录入→筛选→推荐→换菜→确认→完成→撤销→收藏→备份恢复 |
| 部署检查 | 仓库子路径、HashRouter 刷新、加载后离线操作、无控制台异常或资源 404 |
| 人工审阅 | 菜谱可执行性、来源许可、过敏标签、用时与大份量、手机实际操作 |

自动化使用 Chromium 与 WebKit 手机视口。上线前至少在一台 iPhone Safari 与一台 Android Chrome 真机跑主流程；模拟引擎不能代替真机验收。

性能预算为待测目标：320px 无横向溢出；JS/CSS 首屏 gzip 合计目标 ≤350 KB，内容数据 gzip ≤250 KB；60 道菜谱、80 项食材、200 批库存规模，推荐用时在约定的 Android 中端测试机上 p95 ≤500ms，连续测量至少 30 次并记录机型与浏览器。未达标先记录剖析结果，再决定拆包或 Worker，不凭感觉增加架构。

正式发布必须同时通过产品 PRD 的 P01–P18、内容审阅和实际 Pages 子路径验证。营养数据未核验时只可发布明确标识的演示版本，不将其描述为正式准确数据。

## 16. 开发顺序与交付物

1. 初始化工程、路由、Pages 子路径与 CI 骨架。
2. 定义 schema、建立小型固定菜谱集，实现热量、库存和时间纯函数。
3. 接入数据库，实现库存管理与条件输入。
4. 实现推荐、详情、换菜、事务扣减与撤销。
5. 完成收藏、历史、导入导出与迁移检查。
6. 扩充并审阅正式菜谱库，进行性能、兼容性、断网和异常验证。
7. 发布 Pages，交付 README、线上地址、已执行验收记录与已知限制。

每阶段以可运行结果验收。本文描述目标方案；尚未实现、测试或发布应用，不把规划脚本和性能预算视为已完成结果。

## 17. 参考资料

- [cup-ledger README](https://github.com/MCarpediem/cup-ledger/blob/main/README.md)
- [cup-ledger Pages 工作流](https://github.com/MCarpediem/cup-ledger/blob/main/.github/workflows/deploy-pages.yml)
- [folio-study README](https://github.com/MCarpediem/folio-study/blob/main/README.md)
- [folio-study Pages 工作流](https://github.com/MCarpediem/folio-study/blob/main/.github/workflows/pages.yml)
- [GitHub Pages 官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
- [Vite 静态部署文档](https://vite.dev/guide/static-deploy.html)

参考仓库与官方页面已在编写时读取；实际实施时再次核对依赖和工作流版本。
