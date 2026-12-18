import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HAND_LIMIT, getRecipe, ingredientName, type MainGameLogEntry, type MainGameView, type RoomState } from '@fgn/shared';
import { Avatar } from '../Avatar';
import { useRemainingMs } from '../Countdown';
import { Sheet } from '../lobby/Sheet';
import { FALLBACK_COLOR } from '../playerColors';
import { useRoom } from '../../room/RoomContext';
import { IngredientIcon } from './IngredientIcon';
import { RecipeCard } from './RecipeCard';
import { MainGameScene, type ScreenPoint } from './MainGameScene';

/**
 * THE TABLE SCREEN of the main game (loaded on demand, three.js is big): the 3D table (MainGameScene) fills the screen and everything you touch is HTML over it: names with hand size and VP,
 * whose turn it is with the 60 second timer, what just happened, your hand and the action buttons, "My recipe" and the room menu (Leave for everyone, Remove for the host).
 * It draws what the server sent this player and asks for actions; the server decides (a refusal comes back as a message and nothing changes).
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

const describe = (e: MainGameLogEntry, who: string) =>
  e.kind === 'draw' ? `${who} drew a card` : e.kind === 'play' ? `${who} played ${ingredientName(e.ingredient!)}` : e.kind === 'discard' ? `${who} discarded ${ingredientName(e.ingredient!)}`
    : e.kind === 'pass' ? `${who} passed` : e.kind === 'timeout' ? `${who} ran out of time` : e.kind === 'left' ? `${who} left` : `${who} won!`;

export default function MainGameScreen({ room, main, selfId, serverNow, error, run, onLeave }: Props) {
  const { mainAction, kick, returnToLobby } = useRoom();
  const container = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<MainGameScene | null>(null);
  const plates = useRef(new Map<string, HTMLElement>());
  const bowlButton = useRef<HTMLButtonElement | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [panel, setPanel] = useState<null | 'recipe' | 'menu'>(null);
  const [confirm, setConfirm] = useState<null | { text: string; yes: () => void }>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const names = useMemo(() => new Map(room.players.map((p) => [p.id, p])), [room.players]);
  const who = (id: string) => (id === selfId ? 'You' : (names.get(id)?.name ?? 'Someone who left'));
  const isHost = room.hostId === selfId;
  const you = main.you;
  const recipe = you ? getRecipe(you.recipe) : null;
  const myBowl = selfId ? (main.players[selfId]?.bowl ?? []) : [];
  const myTurn = main.activeId === selfId && room.phase === 'turns';
  const secondsLeft = Math.ceil(useRemainingMs(main.turnEndsAt, serverNow) / 1000);
  const needs = (ingredient: string) => !!recipe && (recipe.ingredients as readonly string[]).includes(ingredient) && !myBowl.includes(ingredient as never);
  const card = you?.hand.find((c) => c.id === selected) ?? null;
  const orderKey = main.order.join(',');

  // The 3D table: built once per set of players (someone leaving rebuilds it, which is rare).
  useEffect(() => {
    if (!container.current) return;
    const scene = new MainGameScene(container.current, main.order.map((id) => ({ id, color: room.colors[id] ?? FALLBACK_COLOR })), selfId);
    scene.onProject = (points: Record<string, ScreenPoint>) => {
      for (const [id, el] of plates.current) { const p = points[id]; if (p) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`; }
      const b = selfId ? points[`bowl:${selfId}`] : null;
      if (b && bowlButton.current) bowlButton.current.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px) translate(-50%, -50%)`;
    };
    sceneRef.current = scene;
    return () => { scene.dispose(); sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderKey]);

  // Every new picture from the server goes to the table.
  useEffect(() => {
    sceneRef.current?.setState({ bowls: Object.fromEntries(main.order.map((id) => [id, main.players[id]?.bowl ?? []])), deckCount: main.deckCount, discard: main.discard, activeId: room.phase === 'turns' ? main.activeId : null, log: main.log });
  }, [main, room.phase, orderKey]);

  // A card that is gone (played, discarded) or a turn that is over clears the selection.
  useEffect(() => { if (selected !== null && (!myTurn || !card)) setSelected(null); }, [selected, myTurn, card]);
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(null), 2600); return () => clearTimeout(id); }, [notice]);

  const act = useCallback((action: Parameters<typeof mainAction>[0]) => { void run(mainAction(action)); }, [run, mainAction]);
  const canDraw = myTurn && main.ap > 0 && (you?.hand.length ?? 0) < HAND_LIMIT && main.deckCount + main.discard.length > 0;
  const canPlay = myTurn && main.ap > 0 && !!card && needs(card.ingredient);
  const play = () => { if (canPlay && card) act({ type: 'play', cardId: card.id }); };
  const last = main.log.slice(-3);
  const activeName = main.activeId ? who(main.activeId) : '';

  return (
    <div className="table-screen">
      <div className="table-canvas" ref={container} />

      <div className="table-plates">
        {main.order.map((id) => {
          const p = names.get(id), view = main.players[id];
          return (
            <div key={id} className={`plate${id === main.activeId ? ' active' : ''}${id === selfId ? ' mine' : ''}`} style={{ borderColor: room.colors[id] ?? FALLBACK_COLOR }}
              ref={(el) => { if (el) plates.current.set(id, el); else plates.current.delete(id); }}>
              <Avatar url={p?.avatarUrl} name={p?.name ?? '?'} size={20} />
              <span className="plate-name">{id === selfId ? 'You' : (p?.name ?? '?')}</span>
              <span className="plate-stat" title="Cards in hand">{view?.handCount ?? 0}<small>c</small></span>
              <span className="plate-stat vp" title="Victory points">{view?.vp ?? 0}<small>VP</small></span>
            </div>
          );
        })}
        {myTurn && card && canPlay && <button ref={bowlButton} className="bowl-target" aria-label="Play the card into your bowl" onClick={play}>Tap to play</button>}
      </div>

      <header className="table-top">
        <div className="table-turn">
          <span className="table-round">Round {main.round}</span>
          <strong>{myTurn ? 'Your turn' : activeName ? `${activeName} is playing` : '…'}</strong>
          <span className={`table-clock${secondsLeft <= 10 ? ' low' : ''}`}>{secondsLeft}s</span>
        </div>
        <div className="table-buttons">
          <button className="chip" onClick={() => setPanel('recipe')}>My recipe</button>
          <button className="chip" onClick={() => setPanel('menu')}>Menu</button>
        </div>
      </header>

      <ol className="table-feed" aria-label="What happened">
        {last.map((e) => <li key={e.seq}>{describe(e, who(e.playerId))}</li>)}
      </ol>

      <footer className="table-hand">
        {(error || notice) && <p className="table-error">{error ?? notice}</p>}
        <div className="hand-info">
          <span className="ap" aria-label={`${main.ap} action points`}>{Array.from({ length: Math.max(main.ap, 2) }, (_, i) => <i key={i} className={myTurn && i < main.ap ? 'on' : ''} />)}<small>AP</small></span>
          <span className="hand-vp">{selfId ? (main.players[selfId]?.vp ?? 0) : 0} VP</span>
          {card && !needs(card.ingredient) && <span className="hand-hint">Not in your recipe: discard it{/* (trading arrives with the shop) */}</span>}
        </div>
        <ul className="hand-cards">
          {you?.hand.map((c) => (
            <li key={c.id}>
              <button className={`hand-card${c.id === selected ? ' selected' : ''}${needs(c.ingredient) ? ' need' : ''}`} onClick={() => setSelected(c.id === selected ? null : c.id)} aria-pressed={c.id === selected}>
                <IngredientIcon id={c.ingredient} size={44} />
                <span>{ingredientName(c.ingredient)}</span>
              </button>
            </li>
          ))}
          {you && you.hand.length === 0 && <li className="hand-empty">No cards in hand</li>}
        </ul>
        <div className="actions">
          <button className="primary" disabled={!canDraw} onClick={() => act({ type: 'draw' })}>Draw</button>
          <button disabled={!canPlay} onClick={play}>Play</button>
          <button disabled={!(myTurn && main.ap > 0 && card)} onClick={() => card && act({ type: 'discard', cardId: card.id })}>Discard</button>
          <button onClick={() => setNotice('Trading arrives soon')}>Trade</button>
          <button onClick={() => setNotice('The shop arrives soon')}>Shop</button>
          <button disabled={!myTurn} onClick={() => act({ type: 'endTurn' })}>End turn</button>
        </div>
      </footer>

      {panel === 'recipe' && recipe && (
        <Sheet title="My recipe" onClose={() => setPanel(null)}>
          <RecipeCard recipe={recipe} have={myBowl} size={46} />
          <p className="muted">{myBowl.filter((i) => recipe.ingredients.includes(i)).length} of {recipe.ingredients.length} ingredients in your bowl. Only you can see this.</p>
        </Sheet>
      )}
      {panel === 'menu' && (
        <Sheet title="Menu" onClose={() => { setPanel(null); setConfirm(null); }}>
          <div className="room-sheet">
            {confirm ? (
              <>
                <p>{confirm.text}</p>
                <div className="mg-actions"><button className="primary" onClick={() => { const yes = confirm.yes; setConfirm(null); setPanel(null); yes(); }}>Yes</button><button onClick={() => setConfirm(null)}>No</button></div>
              </>
            ) : (
              <>
                {isHost && room.players.some((p) => p.id !== selfId) && (
                  <section aria-label="Remove a player">
                    <h3>Remove a player</h3>
                    <ul className="players">
                      {room.players.filter((p) => p.id !== selfId).map((p) => (
                        <li key={p.id}><span className="player-name">{p.name}</span><button className="link" onClick={() => setConfirm({ text: `Remove ${p.name} from the room?`, yes: () => void run(kick(p.id)) })}>Remove</button></li>
                      ))}
                    </ul>
                  </section>
                )}
                {isHost && <button onClick={() => setConfirm({ text: 'End the match for everyone and go back to the lobby?', yes: () => void run(returnToLobby()) })}>End the match</button>}
                <button className="link" onClick={() => setConfirm({ text: 'Leave the room? You cannot rejoin a match that is running.', yes: onLeave })}>Leave the room</button>
              </>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
