import { HAND_LIMIT, getRecipe, ingredientName, type MainGameView, type Player, type RoomState } from '@fgn/shared';
import { useRoom } from '../room/RoomContext';
import { Avatar } from './Avatar';
import { useRemainingMs } from './Countdown';

/**
 * TEMPORARY (MVP 4 of the main game migration): a plain, unstyled screen so the main game can be played and judged on real phones before the 3D table exists (MVP 7 deletes this file).
 * It draws what the server sent this player (`main`) and sends actions; it decides nothing. Shows the opening, the turns and the leaderboard.
 */
interface Props {
  room: RoomState;
  main: MainGameView;
  selfId: string | null;
  serverNow: () => number;
  error: string | null;
  run: (action: Promise<string | null>) => Promise<void>;
  onLeave: () => void;
}

export function MainGamePlaceholder({ room, main, selfId, serverNow, error, run, onLeave }: Props) {
  const { mainAction, kick, returnToLobby, newMatch, closeRoom } = useRoom();
  const names = new Map<string, Player>(room.players.map((p) => [p.id, p]));
  const name = (id: string | null) => (id ? (names.get(id)?.name ?? 'someone who left') : '');
  const isHost = room.hostId === selfId;
  const mine = main.you;
  const myTurn = main.activeId === selfId && room.phase === 'turns';
  const secondsLeft = Math.max(0, Math.ceil(useRemainingMs(room.phase === 'opening' ? (room.openingEndsAt ?? 0) : main.turnEndsAt, serverNow) / 1000));
  const recipe = mine ? getRecipe(mine.recipe) : null;
  const myBowl = selfId ? (main.players[selfId]?.bowl ?? []) : [];
  const needs = (ingredient: string) => !!recipe && (recipe.ingredients as readonly string[]).includes(ingredient) && !myBowl.includes(ingredient as never);

  const recipeBlock = recipe && (
    <section>
      <h3>Your recipe (secret): {recipe.name}</h3>
      <ul className="mg-recipe">{recipe.ingredients.map((i) => <li key={i} className={myBowl.includes(i) ? 'have' : ''}>{ingredientName(i)}</li>)}</ul>
      <p className="muted">Collect all the cards to complete your recipe to win!</p>
    </section>
  );

  const footer = (
    <section className="mg-actions">
      {isHost && room.phase !== 'leaderboard' && <button onClick={() => run(returnToLobby())}>End the match (back to the lobby)</button>}
      <button className="link" onClick={onLeave}>Leave the room</button>
    </section>
  );

  if (room.phase === 'opening') {
    return (
      <main className="page"><div className="mg">
        <h1>Setting up the kitchen…</h1>
        <p className="muted">Placeholder opening: the first turn starts in {secondsLeft}.</p>
        <p>Turn order: {main.order.map(name).join(', then ')}</p>
        {recipeBlock}
        {footer}
      </div></main>
    );
  }

  if (room.phase === 'leaderboard') {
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
        {isHost ? (
          <div className="mg-actions">
            <button className="primary" onClick={() => run(newMatch())}>New game</button>
            <button onClick={() => { void run(closeRoom()); }}>Close the room</button>
          </div>
        ) : <p className="muted">Waiting for the host…</p>}
        <button className="link" onClick={onLeave}>Leave the room</button>
      </div></main>
    );
  }

  return (
    <main className="page"><div className="mg">
      <h1>Round {main.round}</h1>
      <p>{myTurn ? <strong>Your turn</strong> : <>It is <strong>{name(main.activeId)}</strong>'s turn</>} · {main.ap} action {main.ap === 1 ? 'point' : 'points'} · {secondsLeft}s</p>
      {recipeBlock}
      {mine && (
        <section>
          <h3>Your hand ({mine.hand.length}/{HAND_LIMIT})</h3>
          <ul className="mg-hand">
            {mine.hand.map((c) => (
              <li key={c.id}>
                <span className={needs(c.ingredient) ? 'mg-card need' : 'mg-card'}>{ingredientName(c.ingredient)}{needs(c.ingredient) ? ' (needed)' : ''}</span>
                <button disabled={!myTurn} onClick={() => run(mainAction({ type: 'play', cardId: c.id }))}>Play</button>
                <button disabled={!myTurn} onClick={() => run(mainAction({ type: 'discard', cardId: c.id }))}>Discard</button>
              </li>
            ))}
          </ul>
          <div className="mg-actions">
            <button className="primary" disabled={!myTurn} onClick={() => run(mainAction({ type: 'draw' }))}>Draw a card</button>
            <button disabled={!myTurn} onClick={() => run(mainAction({ type: 'endTurn' }))}>End turn</button>
          </div>
        </section>
      )}
      {error && <p className="error">{error}</p>}
      <section>
        <h3>The table</h3>
        <p className="muted">Deck: {main.deckCount} cards · Discard pile: {main.discard.length ? main.discard.map(ingredientName).join(', ') : 'empty'}</p>
        <ul className="mg-others">
          {main.order.map((id) => (
            <li key={id} className={id === main.activeId ? 'active' : ''}>
              <Avatar url={names.get(id)?.avatarUrl} name={name(id)} size={24} /> <strong>{name(id)}{id === selfId && ' (you)'}</strong>
              {' '}· {main.players[id].handCount} cards in hand · {main.players[id].vp} VP · bowl: {main.players[id].bowl.length ? main.players[id].bowl.map(ingredientName).join(', ') : 'empty'}
              {isHost && id !== selfId && <button className="link" onClick={() => run(kick(id))}>Remove</button>}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>What happened</h3>
        <ol className="mg-log" reversed>
          {[...main.log].reverse().slice(0, 8).map((e) => (
            <li key={e.seq}>{name(e.playerId)} {e.kind === 'draw' ? 'drew a card' : e.kind === 'play' ? `played ${ingredientName(e.ingredient!)}` : e.kind === 'discard' ? `discarded ${ingredientName(e.ingredient!)}` : e.kind === 'pass' ? 'passed' : e.kind === 'timeout' ? 'ran out of time' : e.kind === 'left' ? 'left' : 'won'}</li>
          ))}
        </ol>
      </section>
      {footer}
    </div></main>
  );
}
