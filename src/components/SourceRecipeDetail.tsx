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
        <a href={recipe.source.url} target="_blank" rel="noopener noreferrer">
          核对完整原文与附加说明
        </a>
      </details>
    </div>
  );
}
