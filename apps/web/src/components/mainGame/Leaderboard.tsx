import { getRecipe, type MainGameView, type RoomState } from '@fgn/shared';
import { Avatar } from '../Avatar';
import { FALLBACK_COLOR } from '../playerColors';
import { useRoom } from '../../room/RoomContext';
import { RecipeCard } from './RecipeCard';

/**
 * THE LEADERBOARD at the end of a match (over the finished dish): every player's recipe is revealed with the ingredients they got into their bowl shown in full and the missing ones grayed out,
 * sorted from most matched to fewest ("matched / needed"). The host chooses New game (back to the lobby, everything reset, the same players) or Close room; everyone else waits.
 */
interface Props { room: RoomState; main: MainGameView; selfId: string | null; error: string | null; run: (action: Promise<string | null>) => Promise<void> }

export function Leaderboard({ room, main, selfId, error, run }: Props) {
  const { newMatch, closeRoom } = useRoom();
  const recipes = main.recipes ?? {};
  const rows = main.order
    .filter((id) => recipes[id])
    .map((id) => { const recipe = getRecipe(recipes[id]), bowl = main.players[id]?.bowl ?? []; return { id, recipe, bowl, matched: recipe.ingredients.filter((i) => bowl.includes(i)).length }; })
    .sort((a, b) => b.matched - a.matched || (a.id === main.winnerId ? -1 : b.id === main.winnerId ? 1 : 0)); // (ties keep the turn order; the winner is always first)
  const wins = room.scores; // (the tally of mini-games each player won this match: not a currency, only shown here)
  const topWins = Math.max(0, ...main.order.map((id) => wins[id] ?? 0));
  const mostWins = topWins > 0 ? main.order.filter((id) => (wins[id] ?? 0) === topWins) : [];
  return (
    <section className="leaderboard" aria-label="Leaderboard">
      <h2>Leaderboard</h2>
      {mostWins.length > 0 && <p className="lb-most">Most mini-games won: <strong>{mostWins.map((id) => room.players.find((p) => p.id === id)?.name ?? 'Someone who left').join(', ')}</strong> ({topWins})</p>}
      <ol>
        {rows.map(({ id, recipe, bowl, matched }, i) => {
          const player = room.players.find((p) => p.id === id);
          return (
            <li key={id} className={id === main.winnerId ? 'winner' : ''} style={{ borderColor: room.colors[id] ?? FALLBACK_COLOR }}>
              <div className="lb-head">
                <span className="lb-rank">{i + 1}</span>
                <Avatar url={player?.avatarUrl} name={player?.name ?? '?'} size={26} />
                <strong>{player?.name ?? 'Someone who left'}{id === selfId && ' (you)'}</strong>
                <span className="lb-score">{matched} / {recipe.ingredients.length}</span>
                <span className="lb-wins" title="Mini-games won">{wins[id] ?? 0} won</span>
              </div>
              <RecipeCard recipe={recipe} have={bowl} size={34} />
            </li>
          );
        })}
      </ol>
      {error && <p className="error">{error}</p>}
      {room.hostId === selfId ? (
        <div className="lb-actions">
          <button className="primary" onClick={() => void run(newMatch())}>New game</button>
          <button onClick={() => void run(closeRoom())}>Close room</button>
        </div>
      ) : <p className="muted">Waiting for the host…</p>}
    </section>
  );
}
