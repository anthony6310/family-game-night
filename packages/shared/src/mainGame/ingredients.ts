/**
 * The ingredient cards of the main game: the only kind of card there is for now. Edit this list (and recipes.ts) to change what is in the game; the deck is made from them (see `copiesOf` in recipes.ts)
 * and a test checks that every recipe only uses ingredients that exist.
 */
export const INGREDIENTS = [
  { id: 'flour', name: 'Flour' },
  { id: 'egg', name: 'Egg' },
  { id: 'butter', name: 'Butter' },
  { id: 'sugar', name: 'Sugar' },
  { id: 'milk', name: 'Milk' },
  { id: 'tomato', name: 'Tomato' },
  { id: 'cheese', name: 'Cheese' },
  { id: 'basil', name: 'Basil' },
  { id: 'onion', name: 'Onion' },
  { id: 'garlic', name: 'Garlic' },
  { id: 'potato', name: 'Potato' },
  { id: 'carrot', name: 'Carrot' },
  { id: 'chicken', name: 'Chicken' },
  { id: 'rice', name: 'Rice' },
  { id: 'chili', name: 'Chili' },
  { id: 'lemon', name: 'Lemon' },
] as const;

export type IngredientId = (typeof INGREDIENTS)[number]['id'];

export const ingredientName = (id: IngredientId): string => INGREDIENTS.find((i) => i.id === id)!.name;
export const isIngredientId = (value: unknown): value is IngredientId => INGREDIENTS.some((i) => i.id === value);
