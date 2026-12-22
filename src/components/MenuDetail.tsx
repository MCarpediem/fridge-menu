import type { Menu } from '../domain/types';
import { grams } from '../domain/types';
import { ingredientMap, nutritionSources } from '../data/catalog';
import { resourceNames } from '../domain/engine';
import { fineMenuSizeText } from '../domain/meal-size';
export function MenuDetail({ menu, historical = false }: { menu: Menu; historical?: boolean }) {
  return (
    <div className="menu-detail">
      <p className="field-note">
        {fineMenuSizeText(menu.recipes)} · 每道菜的食材按 {menu.servings}{' '}
        人计算，合计用量在下方列出。
      </p>
      <div className="detail-banner">
        <span>
          约 <strong>{Math.round(menu.kcal / menu.servings)}</strong> 千卡 / 人
        </span>
        <span>
          约 <strong>{menu.minutes}</strong> 分钟
        </span>
        <span>
          <strong>{menu.servings}</strong> 人份
        </span>
      </div>
      <p className="notice">
        开发演示配方与能量估值，尚未完成人工审核。
        {!menu.nutritionComplete ? '营养数据不完整。' : ''}步骤与时间仅供开发试用。
      </p>
      {historical && (
        <p className="notice">以下为保存时的快照；“已有量”是当时的库存，不代表现在的数量。</p>
      )}
      <h3>整餐食材，一次备齐</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>食材</th>
              <th>用量</th>
              <th>已有量</th>
              <th>缺少 / 状态</th>
              <th>千卡</th>
            </tr>
          </thead>
          <tbody>
            {menu.matches.map((m) => (
              <tr key={m.ingredientId}>
                <th>{menu.ingredientSnapshot[m.ingredientId]?.name || m.ingredientId}</th>
                <td>{grams(m.required)}</td>
                <td>{m.status === 'unknown' ? `≥ ${grams(m.available)}` : grams(m.available)}</td>
                <td>
                  {m.status === 'unknown' ? '待确认用量' : m.missing ? grams(m.missing) : '足够'}
                </td>
                <td>
                  {menu.ingredientSnapshot[m.ingredientId]?.kcalPer100g == null
                    ? '未知'
                    : Math.round(
                        (m.required * menu.ingredientSnapshot[m.ingredientId].kcalPer100g!) / 100,
                      )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="field-note">
        按可食部计量；熟米饭按熟重，其余按条目标注的状态。含食用油及调料。
      </p>
      <h3>按这个顺序，从容开饭</h3>
      <p className="field-note">
        一位操作者，厨具资源冲突时顺次制作；含备菜、加热、烹饪与清理。采购时间不计入。
      </p>
      <ol className="timeline">
        {menu.schedule.map((s, i) => (
          <li key={s.key}>
            <span className="step-number">{i + 1}</span>
            <div>
              <div className="step-time">
                第 {s.start}–{s.end} 分钟 · {s.resources.map((r) => resourceNames[r]).join(' / ')}
              </div>
              <h4>
                {s.recipeName} · {s.label}
              </h4>
              {s.instructions.map((text, j) => (
                <p key={j}>{text}</p>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <details className="source-details">
        <summary>数据口径与来源 · {menu.catalogVersion}</summary>
        {nutritionSources.map((s) => (
          <p key={s.id}>
            {s.name} v{s.version}；{s.basis}。{s.license}。
          </p>
        ))}
        {menu.recipes.map((r) => (
          <p key={r.id}>
            {r.name}：{r.provenance.statement} 更新：{r.provenance.updatedAt}；审核：
            {r.provenance.reviewedBy || '待审核'}。
          </p>
        ))}
        <p>过敏设置仅基于标签，不能保证复合调味品与交叉接触全部覆盖，请核对包装配料。</p>
      </details>
    </div>
  );
}
