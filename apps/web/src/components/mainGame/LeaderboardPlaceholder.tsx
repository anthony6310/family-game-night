import { getRecipe, ingredientName, type MainGameView, type RoomState } from '@fgn/shared';
import { useRoom } from '../../room/RoomContext';

/**
 * TEMPORARY (until MVP 9 builds the real win sequence and leaderboard): a plain list of how far everyone got, with the host's New game / Close room.
 */
interface Props { room: RoomState; main: MainGameView; selfId: string | null; error: string | null; run: (action: Promise<string | null>) => Promise<void>; onLeave: () => void }

export function LeaderboardPlaceholder({ room, main, selfId, error, run, onLeave }: Props) {
  const { newMatch, closeRoom } = useRoom();
  const name = (id: string | null) => (id ? (room.players.find((p) => p.id === id)?.name ?? 'someone who left') : '');
  const recipes = main.recipes ?? {};
  const rows = main.order.map((id) => {
    const r = recipes[id] ? getRecipe(recipes[id]) : null;
    const bowl = main.players[id]?.bowl ?? [];
    return { id, r, bowl, matched: r ? r.ingredients.filter((i) => bowl.includes(i)).length : 0 };
  }).sort((a, b) => b.matched - a.matched);
  return (
    <main className="page"><div className="mg">
      <h1>{name(main.winnerId)} made {main.winnerId && recipes[main.winnerId] ? getRecipe(recipes[main.winnerId]).name : 'their dish'}!</h1>
      <p className="muted">Placeholder leaderboard. Round {main.round}.</p>
      <ul className="mg-others">
        {rows.map(({ id, r, bowl, matched }) => (
          <li key={id}>
            <strong>{name(id)}{id === selfId && ' (you)'}</strong>: {r?.name} ({matched}/{r?.ingredients.length})
            <ul className="mg-recipe">{r?.ingredients.map((i) => <li key={i} className={bowl.includes(i) ? 'have' : ''}>{ingredientName(i)}</li>)}</ul>
          </li>
        ))}
      </ul>
      {error && <p className="error">{error}</p>}
      {room.hostId === selfId ? (
        <div className="mg-actions">
          <button className="primary" onClick={() => run(newMatch())}>New game</button>
          <button onClick={() => { void run(closeRoom()); }}>Close the room</button>
        </div>
      ) : <p className="muted">Waiting for the host…</p>}
      <button className="link" onClick={onLeave}>Leave the room</button>
    </div></main>
  );
}
