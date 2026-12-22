import { ExternalLink } from 'lucide-react';
import type { SourceRecipe } from '../domain/source-types';
import { ingredientMap } from '../data/catalog';
export function SourceRecipeDetail({ recipe }: { recipe: SourceRecipe }) {
  return (
    <div className="source-recipe-detail">
      <div className="source-reference">
        <span className="stock-status good">有原文出处 · {recipe.source.name}</span>
        <a href={recipe.source.url} target="_blank" rel="noopener noreferrer">
          查看固定版本原文 <ExternalLink size={14} />
        </a>
      </div>
      <p className="field-note">
        以下配料和操作来自已收录的具体菜谱，没有通过模型现场编写。无需录入分量；调味与熟度请按原文和实际情况核对。
      </p>
      <h3>备好这些食材</h3>
      <div className="source-ingredient-list">
        {recipe.ingredients
          .filter((i) => i.kind !== 'tool')
          .map((i, index) => (
            <span key={index}>
              {i.ingredientId ? ingredientMap[i.ingredientId]?.name || i.name : i.name}
              {i.optional ? (
                <small>可选</small>
              ) : i.kind === 'seasoning' ? (
                <small>调料</small>
              ) : null}
            </span>
          ))}
      </div>
      {recipe.ingredients.some((i) => i.kind === 'tool') && (
        <p className="field-note">
          原文列出的工具：
          {recipe.ingredients
            .filter((i) => i.kind === 'tool')
            .map((i) => i.name)
            .join('、')}
        </p>
      )}
      {recipe.amountReference?.length ? (
        <details className="source-details">
          <summary>查看原文用量参考（不需要填写）</summary>
          {recipe.amountReference.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </details>
      ) : null}
      <h3>照着原文，一步一步做</h3>
      <ol className="source-steps">
        {recipe.steps.map((text, index) => (
          <li key={index}>
            <span className="step-number">{index + 1}</span>
            <p>{text}</p>
          </li>
        ))}
      </ol>
      <details className="source-details">
        <summary>菜谱来源与收录信息</summary>
        <p>
          {recipe.source.author} · {recipe.source.license} 许可
        </p>
        <p>固定版本：{recipe.source.revision}</p>
        <p>收录日期：{recipe.source.retrievedAt}</p>
        <p>
          对原文进行了段落提取和食材名称索引；可选配料保留标记。原文中的操作参数保留，不自动换算份量。开源出处不等于营养数据或烹饪方法已经由本项目审核。
        </p>
        <a href={recipe.source.url} target="_blank" rel="noopener noreferrer">
          核对完整原文与附加说明
        </a>
      </details>
      <p className="field-note">
        过敏和复合配料仍请自行核对。粗略模式只匹配食材种类，不判断库存数量是否足够，也不计算热量。
      </p>
    </div>
  );
}
