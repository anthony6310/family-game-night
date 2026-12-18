import { INGREDIENTS, type IngredientId } from './ingredients';

/**
 * The recipes of the main game. Every recipe needs exactly RECIPE_SIZE different ingredients; recipes may share ingredients but no two are the same set, and each player is secretly given a
 * different recipe. There must be at least as many recipes as the most players a room holds (MAX_PLAYERS, 8): a test checks it.
 */
export const RECIPE_SIZE = 5;

export const RECIPES = [
  { id: 'margherita-pizza', name: 'Margherita Pizza', ingredients: ['flour', 'tomato', 'cheese', 'basil', 'garlic'] },
  { id: 'lemon-cake', name: 'Lemon Cake', ingredients: ['flour', 'egg', 'sugar', 'butter', 'lemon'] },
  { id: 'chicken-soup', name: 'Chicken Soup', ingredients: ['chicken', 'carrot', 'onion', 'potato', 'garlic'] },
  { id: 'fried-rice', name: 'Fried Rice', ingredients: ['rice', 'egg', 'carrot', 'onion', 'chili'] },
  { id: 'tomato-soup', name: 'Tomato Soup', ingredients: ['tomato', 'onion', 'garlic', 'milk', 'basil'] },
  { id: 'cheesy-potato-bake', name: 'Cheesy Potato Bake', ingredients: ['potato', 'cheese', 'butter', 'milk', 'chili'] },
  { id: 'cheese-omelette', name: 'Cheese Omelette', ingredients: ['egg', 'cheese', 'milk', 'onion', 'chili'] },
  { id: 'spicy-chicken-rice', name: 'Spicy Chicken Rice', ingredients: ['chicken', 'rice', 'onion', 'chili', 'garlic'] },
] as const satisfies readonly { id: string; name: string; ingredients: readonly IngredientId[] }[];

export type RecipeId = (typeof RECIPES)[number]['id'];
export interface Recipe { id: RecipeId; name: string; ingredients: readonly IngredientId[] }

export const getRecipe = (id: RecipeId): Recipe => RECIPES.find((r) => r.id === id)!;

/** How many recipes use an ingredient. */
export const recipesUsing = (ingredient: IngredientId): number => RECIPES.filter((r) => (r.ingredients as readonly IngredientId[]).includes(ingredient)).length;

/**
 * How many copies of each ingredient are in the deck: one for every recipe that uses it, plus EXTRA_COPIES. So even when every recipe is in play at once (8 players) there are enough copies of
 * every ingredient for all of them, with a little to spare for cards that end up in somebody's decoy bowl or the discard pile.
 */
export const EXTRA_COPIES = 2;
export const copiesOf = (ingredient: IngredientId, extraCopies: number = EXTRA_COPIES): number => recipesUsing(ingredient) + extraCopies;
export const DECK_SIZE = INGREDIENTS.reduce((sum, i) => sum + copiesOf(i.id), 0);
