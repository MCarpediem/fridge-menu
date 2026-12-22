import { z } from 'zod';
export const sourceRecipeSchema = z.object({
  id: z.string().min(1).max(150),
  name: z.string().min(1).max(100),
  category: z.string().max(30),
  ingredients: z
    .array(
      z.object({
        name: z.string().min(1).max(300),
        original: z.string().max(500),
        ingredientId: z.string().max(120).nullable(),
        optional: z.boolean(),
        kind: z.enum(['food', 'seasoning', 'tool']),
      }),
    )
    .min(1)
    .max(100),
  steps: z.array(z.string().min(1).max(5000)).min(1).max(200),
  amountReference: z.array(z.string().max(5000)).max(200).optional(),
  source: z.object({
    name: z.string().max(100),
    author: z.string().max(200),
    url: z
      .url()
      .max(2000)
      .refine((s) => s.startsWith('https://'), '来源必须使用 HTTPS'),
    revision: z.string().min(1).max(100),
    license: z.string().min(1).max(100),
    retrievedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
  searchTags: z.array(z.string().max(100)).max(50),
});
export const roughIngredientSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(100),
  ingredientId: z.string().max(120).nullable(),
});
const sourceIngredientSchema = sourceRecipeSchema.shape.ingredients.element;
export const roughMenuSchema = z.object({
  id: z.string().min(1).max(1000),
  recipes: z
    .array(sourceRecipeSchema)
    .min(1)
    .max(6)
    .refine((r) => new Set(r.map((x) => x.id)).size === r.length, '不能重复安排相同菜谱'),
  selected: z.array(roughIngredientSchema).max(500),
  used: z.array(roughIngredientSchema).max(500),
  unused: z.array(roughIngredientSchema).max(500),
  missing: z.array(sourceIngredientSchema).max(100),
  seasonings: z.array(sourceIngredientSchema).max(100),
  containsStaple: z.boolean(),
  score: z.number().finite(),
  servings: z.number().int().min(1).max(6).optional(),
  dishCount: z.number().int().min(1).max(5).optional(),
});
export const roughMealSchema = z.object({
  id: z.string().min(1).max(120),
  recipe: sourceRecipeSchema,
  status: z.enum(['planned', 'completed']),
  createdAt: z.iso.datetime(),
  completedAt: z.iso.datetime().optional(),
  menu: roughMenuSchema.optional(),
});
