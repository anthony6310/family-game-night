import { ingredientName, type IngredientId, type Recipe } from '@fgn/shared';
import { IngredientIcon } from './IngredientIcon';

/**
 * A recipe as a card: its name and its ingredients, each with its picture. With `have` (what a player has played into their bowl) the ingredients they have are drawn in full and the missing ones
 * grayed out: that is the leaderboard's look and the "my recipe" progress. Without it every ingredient is drawn in full.
 */
export function RecipeCard({ recipe, have, size = 52 }: { recipe: Recipe; have?: readonly IngredientId[]; size?: number }) {
  return (
    <section className="recipe-card" aria-label={recipe.name}>
      <h3 className="recipe-name">{recipe.name}</h3>
      <ul className="recipe-ingredients">
        {recipe.ingredients.map((i) => {
          const missing = have !== undefined && !have.includes(i);
          return (
            <li key={i} className={missing ? 'missing' : ''}>
              <IngredientIcon id={i} size={size} dim={missing} />
              <span>{ingredientName(i)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
