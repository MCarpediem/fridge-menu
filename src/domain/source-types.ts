export type RecipeMode = 'rough' | 'fine';
export interface SourceIngredient {
  name: string;
  original: string;
  ingredientId: string | null;
  optional: boolean;
  kind: 'food' | 'seasoning' | 'tool';
}
export interface SourceRecipe {
  id: string;
  name: string;
  category: string;
  ingredients: SourceIngredient[];
  steps: string[];
  amountReference?: string[];
  source: {
    name: string;
    author: string;
    url: string;
    revision: string;
    license: string;
    retrievedAt: string;
  };
  searchTags: string[];
}
export interface RoughIngredient {
  id: string;
  name: string;
  ingredientId: string | null;
}
export interface RoughMeal {
  id: string;
  recipe: SourceRecipe;
  status: 'planned' | 'completed';
  createdAt: string;
  completedAt?: string;
  menu?: RoughMenu;
}
export interface RoughMenu {
  id: string;
  recipes: SourceRecipe[];
  selected: RoughIngredient[];
  used: RoughIngredient[];
  unused: RoughIngredient[];
  missing: SourceIngredient[];
  seasonings: SourceIngredient[];
  containsStaple: boolean;
  score: number;
  servings?: number;
  dishCount?: number;
}
