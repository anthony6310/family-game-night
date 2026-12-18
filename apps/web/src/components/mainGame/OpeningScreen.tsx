import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MAIN_GAME_TITLE, OPENING_FLY_SECONDS, OPENING_ORDER_SECONDS, RECIPE_MESSAGE, getRecipe, type MainGameView, type RoomState,
} from '@fgn/shared';
import { Avatar } from '../Avatar';
import { FALLBACK_COLOR } from '../playerColors';
import { useLatest } from '../useLatest';
import { RecipeCard } from './RecipeCard';
import { OpeningScene, type OpeningPlayer } from './OpeningScene';

/**
 * THE OPENING of the main game, on the phone (loaded on demand: three.js is big). The 3D kitchen (OpeningScene) fills the screen and the words go over it, all timed from the server's clock
 * (`room.openingStartsAt`): the title during the fly-through, then the turn order as each place is named, then (from `room.openingRecipeAt`) the player's own secret recipe with "Got it".
 * When everyone has pressed it, or the safety limit runs out, the server starts the first turn and this screen goes away.
 */
interface Props {
  room: RoomState;
  main: MainGameView;
  selfId: string | null;
  serverNow: () => number;
  /** "Got it": tell the server this player has seen their recipe. Resolves with an error message, or null. */
  onAck: () => Promise<string | null>;
  onLeave: () => void;
}

/** The server's clock, re-read ten times a second (enough for fades). */
function useServerTick(serverNow: () => number): number {
  const [now, setNow] = useState(serverNow());
  useEffect(() => { const id = setInterval(() => setNow(serverNow()), 100); return () => clearInterval(id); }, [serverNow]);
  return now;
}
const fade = (t: number, from: number, to: number, span = 0.5) => Math.min(1, Math.max(0, Math.min((t - from) / span, (to - t) / span)));

export default function OpeningScreen({ room, main, selfId, serverNow, onAck, onLeave }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const latest = useLatest(room);
  const now = useServerTick(serverNow);
  const [error, setError] = useState<string | null>(null);

  // Names and colors are fixed when the opening starts (someone leaving must not change the picture).
  const players = useMemo<OpeningPlayer[]>(
    () => main.order.map((id) => ({ id, name: room.players.find((p) => p.id === id)?.name ?? '?', color: room.colors[id] ?? FALLBACK_COLOR })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!container.current) return;
    const scene = new OpeningScene(container.current, players, selfId);
    scene.elapsed = () => (serverNow() - (latest.current.openingStartsAt ?? serverNow())) / 1000;
    return () => scene.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startsAt = room.openingStartsAt ?? now;
  const t = (now - startsAt) / 1000;
  const recipeStep = room.openingRecipeAt !== null && now >= room.openingRecipeAt;
  const recipe = main.you ? getRecipe(main.you.recipe) : null;
  const acked = selfId !== null && room.openingAckedIds.includes(selfId);
  const stillHere = room.players.filter((p) => !room.offlineIds.includes(p.id));
  const orderEnd = OPENING_FLY_SECONDS + OPENING_ORDER_SECONDS;

  return (
    <div className="opening">
      <div className="opening-canvas" ref={container} />
      <button className="link opening-leave" onClick={onLeave}>Leave the room</button>

      {t < 0 && <p className="opening-center opening-small">Getting the kitchen ready…</p>}
      {t >= 0 && t < OPENING_FLY_SECONDS && (
        <div className="opening-center" style={{ opacity: fade(t, 0.4, OPENING_FLY_SECONDS - 0.4, 0.8) }}>
          <h1 className="opening-title">{MAIN_GAME_TITLE}</h1>
          <p className="opening-small">Everyone is cooking a secret recipe.</p>
        </div>
      )}
      {t >= OPENING_FLY_SECONDS && !recipeStep && (
        <section className="opening-order" aria-label="Turn order">
          <h2>Turn order</h2>
          <ol>
            {players.map((p, i) => {
              const at = OPENING_FLY_SECONDS + 0.3 + (i * OPENING_ORDER_SECONDS * 0.7) / Math.max(1, players.length);
              return (
                <li key={p.id} style={{ opacity: Math.min(1, Math.max(0, (t - at) / 0.4)), borderColor: p.color }}>
                  <span className="opening-num">{i + 1}</span>
                  <Avatar url={room.players.find((x) => x.id === p.id)?.avatarUrl} name={p.name} size={28} />
                  <strong>{p.name}{p.id === selfId && ' (you)'}</strong>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {recipeStep && recipe && (
        <section className="opening-recipe">
          <p className="opening-small">Your secret recipe</p>
          <RecipeCard recipe={recipe} size={42} />
          <p className="opening-message">{RECIPE_MESSAGE}</p>
          {error && <p className="error">{error}</p>}
          {acked
            ? <p className="muted">Waiting for the others… ({room.openingAckedIds.filter((id) => stillHere.some((p) => p.id === id)).length}/{stillHere.length})</p>
            : <button className="primary" onClick={() => void onAck().then(setError)}>Got it!</button>}
        </section>
      )}
      {t >= OPENING_FLY_SECONDS && recipeStep && t < orderEnd + 3 && <span className="opening-order-strip">{players.map((p, i) => `${i + 1}. ${p.name}`).join('   ')}</span>}
    </div>
  );
}
