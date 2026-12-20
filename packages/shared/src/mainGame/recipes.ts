import { INGREDIENTS, type IngredientId } from './ingredients';

/**
 * The recipes of the main game: FOUR. Every recipe needs exactly RECIPE_SIZE different ingredients and every player is secretly dealt one at random; two players can get the same recipe.
 * The recipes are built to SHARE: every ingredient is in at least two of them (onion is in all four, garlic and tomato in three, the other five in two), even where that makes a recipe a little odd. Only these 8 ingredients are in the deck
 * (the others have no copies), so there are no dead cards; the art for the unused ones is kept in case a recipe uses them later.
 */
export const RECIPE_SIZE = 5;

export const RECIPES = [
  { id: 'margherita-pizza', name: 'Margherita Pizza', ingredients: ['onion', 'tomato', 'cheese', 'garlic', 'egg'] },
  { id: 'chicken-soup', name: 'Chicken Soup', ingredients: ['onion', 'chicken', 'tomato', 'garlic', 'chili'] },
  { id: 'fried-rice', name: 'Fried Rice', ingredients: ['onion', 'rice', 'egg', 'cheese', 'tomato'] },
  { id: 'spicy-chicken-rice', name: 'Spicy Chicken Rice', ingredients: ['onion', 'chicken', 'rice', 'chili', 'garlic'] },
] as const satisfies readonly { id: string; name: string; ingredients: readonly IngredientId[] }[];

export type RecipeId = (typeof RECIPES)[number]['id'];
export interface Recipe { id: RecipeId; name: string; ingredients: readonly IngredientId[] }

export const getRecipe = (id: RecipeId): Recipe => RECIPES.find((r) => r.id === id)!;

/** How many recipes use an ingredient. */
export const recipesUsing = (ingredient: IngredientId): number => RECIPES.filter((r) => (r.ingredients as readonly IngredientId[]).includes(ingredient)).length;

/**
 * How many copies of each ingredient are in the deck: none for an ingredient no recipe uses, otherwise TWO for every recipe that uses it plus EXTRA_COPIES. (With up to 8 players dealt a recipe at random, an ingredient several
 * recipes share is wanted by more players, so it has more copies: onion and garlic 8, the others 4 to 6.)
 */
export const EXTRA_COPIES = 2;
export const copiesOf = (ingredient: IngredientId, extraCopies: number = EXTRA_COPIES): number => (recipesUsing(ingredient) === 0 ? 0 : recipesUsing(ingredient) * 2 + extraCopies);
export const DECK_SIZE = INGREDIENTS.reduce((sum, i) => sum + copiesOf(i.id), 0);
