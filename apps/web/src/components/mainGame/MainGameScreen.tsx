import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ACTIVE_GAMES, ADVANTAGE_INFO, HAND_LIMIT, WIN_DISH_AT, WIN_SWIRL_AT, getRecipe, ingredientName, type MainGameLogEntry, type MainGameView, type RoomState } from '@fgn/shared';
import { audio } from '../../audio/spatialAudio';
import { cardDiscard, cardDraw, cardPlay, shopBuy, shopSwap, tradeAccept, tradeCancel, tradeDone, tradeOpen, turnTick, winDish, winSwirl, yourTurn } from '../../audio/mainGameSounds';
import { CardHand } from './CardHand';
import { Avatar } from '../Avatar';
import { useRemainingMs } from '../Countdown';
import { Sheet } from '../lobby/Sheet';
import { FALLBACK_COLOR } from '../playerColors';
import { useLatest } from '../useLatest';
import { useRoom } from '../../room/RoomContext';
import { IngredientIcon } from './IngredientIcon';
import { Leaderboard } from './Leaderboard';
import { OpeningOverlay } from './OpeningOverlay';
import { RecipeCard } from './RecipeCard';
import { AdvantageRoulette } from './AdvantageRoulette';
import { AdvantageUse } from './AdvantageUse';
import { TradePanel } from './TradePanel';
import { TURN_ANNOUNCE_MS, TurnAnnouncement } from './TurnAnnouncement';
import { MainGameScene, type ScreenPoint } from './MainGameScene';

/**
 * THE TABLE SCREEN of the main game (loaded on demand, three.js is big): the 3D table (MainGameScene) fills the screen and everything you touch is HTML over it: names with hand size and advantages,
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
  /** "Got it" in the opening's recipe step. */
  onAck: () => Promise<string | null>;
}

const advantageText = (e: MainGameLogEntry, who: string, other: string) => {
  switch (e.advantage) {
    case 'stealIngredient': return `${who} stole ${ingredientName(e.ingredient!)} from ${other}'s bowl`;
    case 'fromDiscard': return `${who} took ${ingredientName(e.ingredient!)} from the discard pile`;
    default: return `${who} stole a card from ${other}`;
  }
};
const describe = (e: MainGameLogEntry, who: string, other: string) =>
  e.kind === 'advantage' ? advantageText(e, who, other) : e.kind === 'trade' ? `${who} traded with ${other}` : e.kind === 'tradeCancel' ? `The trade with ${other} was called off`
    : e.kind === 'draw' ? `${who} drew a card` : e.kind === 'play' ? `${who} played ${ingredientName(e.ingredient!)}` : e.kind === 'discard' ? `${who} discarded ${ingredientName(e.ingredient!)}`
    : e.kind === 'pass' ? `${who} passed` : e.kind === 'timeout' ? `${who} ran out of time` : e.kind === 'left' ? `${who} left` : `${who} won!`;

export default function MainGameScreen({ room, main, selfId, serverNow, error, run, onLeave, onAck }: Props) {
  const { mainAction, kick, returnToLobby, setNextGame } = useRoom();
  const container = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<MainGameScene | null>(null);
  const plates = useRef(new Map<string, HTMLElement>());
  const [panel, setPanel] = useState<null | 'recipe' | 'menu' | 'partner'>(null);
  const [confirm, setConfirm] = useState<null | { text: string; yes: () => void }>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [announce, setAnnounce] = useState<string | null>(null); // whose turn has just started (for the two seconds of the announcement)
  const [toast, setToast] = useState<string | null>(null); // a steal or other advantage that was just used (there is no event log)

  const names = useMemo(() => new Map(room.players.map((p) => [p.id, p])), [room.players]);
  const who = (id: string) => (id === selfId ? 'You' : (names.get(id)?.name ?? 'Someone who left'));
  const isHost = room.hostId === selfId;
  const you = main.you;
  const recipe = you ? getRecipe(you.recipe) : null;
  const myBowl = selfId ? (main.players[selfId]?.bowl ?? []) : [];
  const myTurn = main.activeId === selfId && room.phase === 'turns';
  const secondsLeft = Math.ceil(useRemainingMs(main.turnEndsAt, serverNow) / 1000);
  const needs = (ingredient: string) => !!recipe && (recipe.ingredients as readonly string[]).includes(ingredient) && !myBowl.includes(ingredient as never);
  const orderKey = main.order.join(',');
  const trade = main.trade;
  const latest = useLatest(room);
  const opening = room.phase === 'opening';
  // names and colors are fixed when the opening starts (someone leaving must not change the picture)
  const openingPlayers = useMemo(() => main.order.map((id) => ({ id, name: room.players.find((p) => p.id === id)?.name ?? '?', color: room.colors[id] ?? FALLBACK_COLOR })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []);
  const ending = room.phase === 'win' || room.phase === 'leaderboard';
  const winnerId = main.winnerId, winRecipe = winnerId && main.recipes ? main.recipes[winnerId] : null;
  const winNow = useRemainingMs(room.winEndsAt ?? 0, serverNow); // (re-draws ten times a second during the win sequence, for the banner)
  void winNow;
  const winT = ending && room.winStartsAt !== null ? (serverNow() - room.winStartsAt) / 1000 : 0;
  const involved = !!trade && !!selfId && (trade.initiatorId === selfId || trade.partnerId === selfId);
  const others = main.order.filter((id) => id !== selfId);

  // The 3D table: built once per set of players (someone leaving rebuilds it, which is rare).
  useEffect(() => {
    if (!container.current) return;
    const scene = new MainGameScene(container.current, main.order.map((id) => ({ id, color: room.colors[id] ?? FALLBACK_COLOR })), selfId);
    scene.onProject = (points: Record<string, ScreenPoint>) => {
      for (const [id, el] of plates.current) { const p = points[id]; if (p) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`; }
    };
    sceneRef.current = scene;
    return () => { scene.dispose(); sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderKey]);

  // Every new picture from the server goes to the table.
  useEffect(() => {
    sceneRef.current?.setState({ bowls: Object.fromEntries(main.order.map((id) => [id, main.players[id]?.bowl ?? []])), deckCount: main.deckCount, discard: main.discard, activeId: room.phase === 'turns' ? main.activeId : null, log: main.log });
  }, [main, room.phase, orderKey]);

  // The win sequence and the leaderboard: the table scene shows the swirl and the dish, timed on the server's clock.
  useEffect(() => {
    if (!ending || !winnerId || !winRecipe) { sceneRef.current?.setWin(null); return; }
    sceneRef.current?.setWin({ winnerId, recipeId: winRecipe, elapsed: () => (serverNow() - (latest.current.winStartsAt ?? serverNow())) / 1000 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ending, winnerId, winRecipe, orderKey]);

  // SOUNDS (audio/mainGameSounds.ts): what just happened at the table (the first picture makes none), your turn, the trade table, the last seconds of your turn, and the win sequence.
  const seenSeq = useRef<number | null>(null);
  useEffect(() => {
    const newest = main.log.length ? main.log[main.log.length - 1].seq : -1;
    if (seenSeq.current !== null) {
      for (const e of main.log) {
        if (e.seq <= seenSeq.current) continue;
        if (e.kind === 'draw') audio.playFlat(cardDraw, 0.5);
        else if (e.kind === 'play') audio.playFlat(cardPlay, 0.6);
        else if (e.kind === 'discard') audio.playFlat(cardDiscard, 0.5);
        else if (e.kind === 'advantage') { audio.playFlat(e.advantage === 'fromDiscard' ? shopBuy : shopSwap, 0.5); setToast(describe(e, who(e.playerId), e.otherId ? who(e.otherId) : '')); }
        else if (e.kind === 'trade') audio.playFlat(tradeDone, 0.6);
        else if (e.kind === 'tradeCancel') audio.playFlat(tradeCancel, 0.5);
      }
    }
    seenSeq.current = Math.max(seenSeq.current ?? -1, newest);
  }, [main.log]);
  const wasMyTurn = useRef(false);
  useEffect(() => {
    if (myTurn && !wasMyTurn.current) audio.playFlat(yourTurn, 0.6);
    wasMyTurn.current = myTurn;
  }, [myTurn]);
  const tradeOpened = useRef(false), acceptedCount = useRef(0);
  useEffect(() => {
    if (trade && !tradeOpened.current) audio.playFlat(tradeOpen, 0.6);
    tradeOpened.current = !!trade;
    const accepted = trade?.accepted.length ?? 0;
    if (accepted > acceptedCount.current) audio.playFlat(tradeAccept, 0.5);
    acceptedCount.current = accepted;
  }, [trade]);
  useEffect(() => { if (myTurn && !trade && secondsLeft > 0 && secondsLeft <= 5) audio.playFlat(turnTick, 0.5); }, [myTurn, trade, secondsLeft]);
  const winSoundsFor = useRef<string | null>(null);
  useEffect(() => {
    if (room.phase !== 'win' || !winnerId || winSoundsFor.current === winnerId || room.winStartsAt === null) return;
    winSoundsFor.current = winnerId;
    const t = (serverNow() - room.winStartsAt) / 1000;
    if (t < WIN_SWIRL_AT) audio.playFlat(winSwirl, 0.6, WIN_SWIRL_AT - t);
    if (t < WIN_DISH_AT) audio.playFlat(winDish, 0.7, WIN_DISH_AT - t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.phase, winnerId]);

  // The opening runs on this same scene (one camera all the way from the opening into the turns).
  useEffect(() => {
    if (!opening) { sceneRef.current?.setOpening(null); return; }
    sceneRef.current?.setOpening({ elapsed: () => (serverNow() - (latest.current.openingStartsAt ?? serverNow())) / 1000, names: Object.fromEntries(openingPlayers.map((p) => [p.id, p.name])) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening, orderKey]);

  // THE CHANGE OF TURN: every new turn is announced for two seconds (not to someone who just joined in the middle of one).
  const announced = useRef<string | null>(null), mountedPhase = useRef(room.phase);
  useEffect(() => {
    if (room.phase !== 'turns' || !main.activeId) return;
    const key = `${main.round}:${main.activeId}`;
    if (announced.current === null && mountedPhase.current === 'turns') { announced.current = key; return; }
    if (announced.current === key) return;
    announced.current = key;
    setAnnounce(main.activeId);
  }, [room.phase, main.activeId, main.round]);
  useEffect(() => { if (!announce) return; const id = setTimeout(() => setAnnounce(null), TURN_ANNOUNCE_MS); return () => clearTimeout(id); }, [announce]);
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(null), 2600); return () => clearTimeout(id); }, [notice]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 4200); return () => clearTimeout(id); }, [toast]);

  const act = useCallback((action: Parameters<typeof mainAction>[0]) => { void run(mainAction(action)); }, [run, mainAction]);
  // Once a turn each: a draw (if there is room and a card), a play (a card your recipe needs), a discard (if you have a card). Advantages give more (the sheet).
  const bonus = you?.bonus ?? { draws: 0, discards: 0, trades: 0 }; // extra draws, discards and trades won in mini-games: draws and discards are spent automatically on a second draw / discard in a turn; a trade is what shows the Trade button
  const canDraw = myTurn && !trade && (!main.turn.drew || bonus.draws > 0) && (you?.hand.length ?? 0) < HAND_LIMIT && main.deckCount + main.discard.length > 0;
  const canPlay = myTurn && !trade && !main.turn.played;
  const canDiscard = myTurn && !trade && (!main.turn.discarded || bonus.discards > 0);
  // The trade table in 3D: the camera moves in and the two offers are laid out (the other trader on the left, you on the right).
  useEffect(() => {
    if (!trade) { sceneRef.current?.setTrade(null); return; }
    const [l, r] = involved && selfId ? [trade.initiatorId === selfId ? trade.partnerId : trade.initiatorId, selfId] : [trade.initiatorId, trade.partnerId];
    const ing = (id: string) => (trade.cards?.[id] ?? []).map((c) => c.ingredient);
    sceneRef.current?.setTrade({ leftId: l, rightId: r, vp: [0, 0], cards: trade.cards ? [ing(l), ing(r)] : null });
  }, [trade, involved, selfId, orderKey]);
  const activeName = main.activeId ? who(main.activeId) : '';

  return (
    <div className="table-screen">
      <div className="table-canvas" ref={container} />

      {opening && <OpeningOverlay room={room} main={main} selfId={selfId} serverNow={serverNow} players={openingPlayers} onAck={onAck} onLeave={onLeave} />}
      {ending && winnerId && winRecipe && (
        <header className="win-banner">
          {winT < WIN_DISH_AT
            ? <p className="win-small">{who(winnerId) === 'You' ? 'You' : who(winnerId)} completed {who(winnerId) === 'You' ? 'your' : 'their'} recipe!</p>
            : <><p className="win-small">{who(winnerId) === 'You' ? 'You made' : `${who(winnerId)} made`}</p><h1>{getRecipe(winRecipe).name}</h1></>}
        </header>
      )}
      {ending && <button className="chip win-menu" onClick={() => setPanel('menu')}>Menu</button>}
      {room.phase === 'leaderboard' && <Leaderboard room={room} main={main} selfId={selfId} error={error} run={run} />}

      {announce && <TurnAnnouncement name={who(announce)} mine={announce === selfId} color={room.colors[announce] ?? FALLBACK_COLOR} />}
      {toast && <p className="table-toast" role="status">{toast}</p>}
      {room.phase === 'advantage' && room.advantage && (room.advantage.stage === 'roulette'
        ? <AdvantageRoulette room={room} serverNow={serverNow} selfId={selfId} />
        : <AdvantageUse room={room} main={main} selfId={selfId} serverNow={serverNow} nameOf={who} act={act} error={error} />)}
      {!ending && !opening && room.phase !== 'advantage' && <>
      <div className="table-plates">
        {main.order.map((id) => {
          const p = names.get(id), view = main.players[id];
          return (
            <div key={id} className={`plate${id === main.activeId ? ' active' : ''}${id === selfId ? ' mine' : ''}`} style={{ borderColor: room.colors[id] ?? FALLBACK_COLOR }}
              ref={(el) => { if (el) plates.current.set(id, el); else plates.current.delete(id); }}>
              <Avatar url={p?.avatarUrl} name={p?.name ?? '?'} size={20} />
              <span className="plate-name">{id === selfId ? 'You' : (p?.name ?? '?')}</span>
              <span className="plate-stat" title="Cards in hand">{view?.handCount ?? 0}<small>c</small></span>
              {(view?.advantages ?? 0) > 0 && <span className="plate-stat vp" title="Extra draws and discards held">+{view!.advantages}</span>}
            </div>
          );
        })}
      </div>

      <header className="table-top">
        <div className="table-turn">
          <span className="table-round">Round {main.round}</span>
          <strong>{trade ? `${who(trade.initiatorId)} and ${who(trade.partnerId)} are trading` : myTurn ? 'Your turn' : activeName ? `${activeName} is playing` : '…'}</strong>
          <span className={`table-clock${secondsLeft <= 10 ? ' low' : ''}`}>{secondsLeft}s</span>
        </div>
        <div className="table-buttons">
          <button className="chip" onClick={() => setPanel('recipe')}>My recipe</button>
          <button className="chip" onClick={() => setPanel('menu')}>Menu</button>
        </div>
      </header>

      <footer className="table-hand">
        {(error || notice) && <p className="table-error">{error ?? notice}</p>}
        {involved && selfId && you ? <TradePanel main={main} selfId={selfId} nameOf={who} hand={you.hand} serverNow={serverNow} act={act} /> : <>
        {trade && <p className="trade-banner">{who(trade.initiatorId)} and {who(trade.partnerId)} are trading</p>}
        <div className="hand-info">
          <span className="turn-steps" aria-label="What you can do this turn">
            {([['Draw', main.turn.drew], ['Play', main.turn.played], ['Discard', main.turn.discarded]] as const).map(([name, did]) => <span key={name} className={`step${myTurn && did ? ' done' : ''}`}>{name}{myTurn && did ? ' ✓' : ''}</span>)}
          </span>
          {(bonus.draws > 0 || bonus.discards > 0 || bonus.trades > 0) && (
            <span className="extras" aria-label="Your extra draws and discards">
              {bonus.draws > 0 && <span className="extra">+{bonus.draws} {bonus.draws === 1 ? 'draw' : 'draws'}</span>}
              {bonus.discards > 0 && <span className="extra">+{bonus.discards} {bonus.discards === 1 ? 'discard' : 'discards'}</span>}
              {bonus.trades > 0 && <span className="extra">+{bonus.trades} {bonus.trades === 1 ? 'trade' : 'trades'}</span>}
            </span>
          )}
        </div>
        {you && <CardHand hand={you.hand} needed={(c) => needs(c.ingredient)} canPlay={canPlay} canDiscard={canDiscard} onPlay={(c) => act({ type: 'play', cardId: c.id })} onDiscard={(c) => act({ type: 'discard', cardId: c.id })} onNotice={setNotice} />}
        <div className="actions">
          <button className="primary" disabled={!canDraw} onClick={() => act({ type: 'draw' })}>Draw</button>
          {bonus.trades > 0 && <button disabled={!!trade} onClick={() => (myTurn ? setPanel('partner') : setNotice('You can trade on your own turn'))}>Trade{bonus.trades > 1 ? ` (${bonus.trades})` : ''}</button>}
          <button disabled={!myTurn || !!trade} onClick={() => act({ type: 'endTurn' })}>End turn</button>
        </div>
        </>}
      </footer>

      </>}

      {panel === 'partner' && (
        <Sheet title="Trade with whom?" onClose={() => setPanel(null)}>
          <p className="muted">Both of you put cards on the table and swap them if you both accept. A completed trade uses up your Trade advantage.</p>
          <ul className="players">
            {others.map((id) => <li key={id}><span className="player-name">{who(id)}</span><button className="primary" onClick={() => { setPanel(null); act({ type: 'tradeOpen', partnerId: id }); }}>Trade</button></li>)}
          </ul>
        </Sheet>
      )}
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
                {isHost && (
                  <section aria-label="Next mini-game">
                    <h3>Next mini-game</h3>
                    <select value={room.nextGame ?? ''} onChange={(e) => void run(setNextGame(e.target.value === '' ? null : (e.target.value as NonNullable<RoomState['nextGame']>)))}>
                      <option value="">Random</option>
                      {ACTIVE_GAMES.filter((g) => room.players.length >= g.minPlayers && room.players.length <= g.maxPlayers).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </select>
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
