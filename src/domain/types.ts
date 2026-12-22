export type Category = '蔬菜' | '肉禽' | '水产' | '蛋奶豆' | '主食' | '调味品' | '其他';
export type Resource = 'cook' | 'burner' | 'wok' | 'riceCooker' | 'oven' | 'pot';
export type Role = 'completeMeal' | 'staple' | 'protein' | 'vegetable' | 'soup';
export interface Ingredient {
  catalogOrigin?: 'standard' | 'recipe';
  id: string;
  name: string;
  aliases: string[];
  category: Category;
  state: 'raw' | 'cooked' | 'readyToEat' | 'unknown';
  kcalPer100g: number | null;
  nutritionSourceId: string | null;
  unitConversions: { unit: string; grams: number; estimated: boolean }[];
  allergenTags: string[];
  containsIngredientIds: string[];
}
export interface Stage {
  id: string;
  label: string;
  minutes: number;
  dependsOn: string[];
  resources: Resource[];
  batchSize?: number;
  perServingMinutes?: number;
}
export interface Recipe {
  id: string;
  revision: number;
  name: string;
  role: Role;
  tags: string[];
  baseServings: number;
  minServings: number;
  maxServings: number;
  ingredients: {
    ingredientId: string;
    gramsAtBaseServings: number;
    optional: boolean;
    enabled: boolean;
  }[];
  steps: { id: string; text: string; stageId: string }[];
  stages: Stage[];
  requiredEquipment: Resource[];
  reviewStatus: 'draft' | 'reviewed';
  provenance: {
    statement: string;
    nutritionSourceIds: string[];
    reviewedBy: string | null;
    updatedAt: string;
  };
}
export interface Lot {
  id: string;
  ingredientId: string | null;
  customName: string;
  quantityGrams: number | null;
  plannedUseDate: string | null;
  revision: number;
}
export interface Conditions {
  servings: number;
  dishCount?: number | null;
  calories: [number, number] | null;
  maxMinutes: number | null;
  allowShopping: boolean;
  maxMissing: number;
  equipment: Resource[];
  excluded: string[];
  allergens: string[];
  pantry: string[];
  prioritizeSoon: boolean;
}
export interface Settings extends Conditions {
  id: 'preferences';
}
export interface Match {
  ingredientId: string;
  required: number;
  available: number;
  missing: number | null;
  status: 'absent' | 'insufficient' | 'sufficient' | 'unknown';
}
export interface ScheduledStage {
  key: string;
  recipeName: string;
  label: string;
  start: number;
  end: number;
  resources: Resource[];
  instructions: string[];
}
export interface Menu {
  id: string;
  recipes: Recipe[];
  servings: number;
  requirements: Record<string, number>;
  ingredientSnapshot: Record<
    string,
    { name: string; kcalPer100g: number | null; state: string; nutritionSourceId: string | null }
  >;
  kcal: number;
  nutritionComplete: boolean;
  minutes: number;
  schedule: ScheduledStage[];
  matches: Match[];
  score: number;
  reason: string;
  conditions: Conditions;
  epoch: number;
  catalogVersion: string;
}
export interface Plan {
  id: string;
  status: 'planned' | 'completed' | 'cancelled';
  snapshot: Menu;
  createdAt: string;
  completedAt?: string;
  actualUsage?: { ingredientId: string; actual: number; purchased: number }[];
  actualKcal?: number | null;
}
export interface Favorite {
  id: string;
  recipeIds: string[];
  servings: number;
  createdAt: string;
  sourceRecipe?: import('./source-types').SourceRecipe;
  sourceMenu?: import('./source-types').RoughMenu;
}
export interface Change {
  lotId: string;
  grams: number;
  before: Lot;
  afterRevision: number;
  unknownAfter?: number | null;
}
export interface Operation {
  id: string;
  planId: string;
  kind: 'complete' | 'undo';
  changes: Change[];
  createdAt: string;
  reversalOf?: string;
}
export const defaults: Settings = {
  id: 'preferences',
  servings: 1,
  calories: [400, 600],
  maxMinutes: 30,
  allowShopping: false,
  maxMissing: 2,
  equipment: ['burner', 'wok'],
  excluded: [],
  allergens: [],
  pantry: [],
  prioritizeSoon: true,
};
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export const grams = (n: number) => `${Math.round(n * 10) / 10} 克`;
