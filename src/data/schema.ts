import { z } from 'zod';
import {
  roughIngredientSchema,
  roughMealSchema,
  roughMenuSchema,
  sourceRecipeSchema,
} from './source-schema';
const id = z.string().min(1).max(120);
export const quantity = z
  .number()
  .finite()
  .min(0)
  .max(1000000)
  .refine((n) => Math.abs(n * 10 - Math.round(n * 10)) < 1e-6, '克数最多一位小数');
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(s + 'T12:00:00');
    return (
      !isNaN(d.getTime()) &&
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` ===
        s
    );
  }, '日期无效');
export const lotSchema = z
  .object({
    id,
    ingredientId: id.nullable(),
    customName: z.string().max(80),
    quantityGrams: quantity.nullable(),
    plannedUseDate: date.nullable(),
    revision: z.number().int().min(0),
  })
  .refine((l) => l.ingredientId !== null || l.customName.trim().length > 0, '请输入食材名称');
const resource = z.enum(['cook', 'burner', 'wok', 'riceCooker', 'oven', 'pot']);
export const conditionsSchema = z.object({
  servings: z.number().int().min(1).max(6),
  dishCount: z.number().int().min(1).max(5).nullable().optional(),
  calories: z
    .tuple([z.number().finite().min(1).max(10000), z.number().finite().min(1).max(10000)])
    .nullable()
    .refine((v) => v === null || v[0] <= v[1], '热量下限不能大于上限'),
  maxMinutes: z.number().int().min(1).max(240).nullable(),
  allowShopping: z.boolean(),
  maxMissing: z.number().int().min(1).max(3),
  equipment: z.array(resource).max(6),
  excluded: z.array(id).max(500),
  allergens: z.array(z.string().max(30)).max(30),
  pantry: z.array(id).max(100),
  prioritizeSoon: z.boolean(),
});
export const settingsSchema = conditionsSchema.extend({ id: z.literal('preferences') });
const stageSchema = z.object({
  id,
  label: z.string().max(200),
  minutes: z.number().finite().positive().max(10000),
  dependsOn: z.array(id).max(100),
  resources: z.array(resource).max(6),
  batchSize: z.number().int().positive().optional(),
  perServingMinutes: z.number().finite().nonnegative().optional(),
});
export const recipeSchema = z.object({
  id,
  revision: z.number().int().positive(),
  name: z.string().max(100),
  role: z.enum(['completeMeal', 'staple', 'protein', 'vegetable', 'soup']),
  tags: z.array(z.string().max(50)).max(30),
  baseServings: z.number().int().min(1).max(6),
  minServings: z.number().int().min(1).max(6),
  maxServings: z.number().int().min(1).max(6),
  ingredients: z
    .array(
      z.object({
        ingredientId: id,
        gramsAtBaseServings: z.number().finite().positive().max(1000000),
        optional: z.boolean(),
        enabled: z.boolean(),
      }),
    )
    .max(100),
  steps: z.array(z.object({ id, text: z.string().max(5000), stageId: id })).max(100),
  stages: z.array(stageSchema).max(100),
  requiredEquipment: z.array(resource).max(6),
  reviewStatus: z.enum(['draft', 'reviewed']),
  provenance: z.object({
    statement: z.string().max(2000),
    nutritionSourceIds: z.array(id),
    reviewedBy: z.string().max(100).nullable(),
    updatedAt: date,
  }),
});
const match = z.object({
  ingredientId: id,
  required: z.number().finite().nonnegative(),
  available: z.number().finite().nonnegative(),
  missing: z.number().finite().nonnegative().nullable(),
  status: z.enum(['absent', 'insufficient', 'sufficient', 'unknown']),
});
export const menuSchema = z.object({
  id: z.string().min(1).max(500),
  recipes: z.array(recipeSchema).min(1).max(6),
  servings: z.number().int().min(1).max(6),
  requirements: z.record(id, z.number().finite().nonnegative().max(1000000)),
  ingredientSnapshot: z.record(
    id,
    z.object({
      name: z.string().max(100),
      kcalPer100g: z.number().finite().nonnegative().nullable(),
      state: z.string().max(30),
      nutritionSourceId: id.nullable(),
    }),
  ),
  kcal: z.number().finite().nonnegative().max(1000000),
  nutritionComplete: z.boolean(),
  minutes: z.number().finite().nonnegative().max(1000000),
  schedule: z
    .array(
      z.object({
        key: z.string().max(250),
        recipeName: z.string().max(100),
        label: z.string().max(200),
        start: z.number().finite().nonnegative(),
        end: z.number().finite().nonnegative(),
        resources: z.array(resource),
        instructions: z.array(z.string().max(5000)).max(100),
      }),
    )
    .max(300),
  matches: z.array(match).max(500),
  score: z.number().finite(),
  reason: z.string().max(1000),
  conditions: conditionsSchema,
  epoch: z.number().int().nonnegative(),
  catalogVersion: id,
});
export const planSchema = z.object({
  id,
  status: z.enum(['planned', 'completed', 'cancelled']),
  snapshot: menuSchema,
  createdAt: z.iso.datetime(),
  completedAt: z.iso.datetime().optional(),
  actualUsage: z
    .array(z.object({ ingredientId: id, actual: quantity, purchased: quantity }))
    .max(500)
    .optional(),
  actualKcal: z.number().finite().nonnegative().nullable().optional(),
});
export const favoriteSchema = z.object({
  id: z.string().min(1).max(1000),
  recipeIds: z.array(id).min(1).max(6),
  servings: z.number().int().min(1).max(6),
  createdAt: z.iso.datetime(),
  sourceRecipe: sourceRecipeSchema.optional(),
  sourceMenu: roughMenuSchema.optional(),
});
export const operationSchema = z.object({
  id,
  planId: id,
  kind: z.enum(['complete', 'undo']),
  changes: z
    .array(
      z.object({
        lotId: id,
        grams: z.number().finite().nonnegative().max(1000000),
        before: lotSchema,
        afterRevision: z.number().int().nonnegative(),
        unknownAfter: quantity.nullable().optional(),
      }),
    )
    .max(20000),
  createdAt: z.iso.datetime(),
  reversalOf: id.optional(),
});
export const backupSchema = z.object({
  applicationId: z.literal('fridge-menu'),
  formatVersion: z.union([z.literal(1), z.literal(2)]),
  catalogVersion: id,
  exportedAt: z.iso.datetime(),
  inventoryLots: z.array(lotSchema),
  settings: settingsSchema,
  mealPlans: z.array(planSchema),
  favorites: z.array(favoriteSchema),
  inventoryOperations: z.array(operationSchema),
  roughIngredients: z.array(roughIngredientSchema).default([]),
  roughMeals: z.array(roughMealSchema).default([]),
  preferredMode: z.enum(['rough', 'fine']).default('rough'),
  ingredientUsage: z
    .record(z.string().min(1).max(500), z.number().int().min(0).max(1000000))
    .default({}),
});
