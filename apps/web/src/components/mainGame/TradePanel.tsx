import { HAND_LIMIT, ingredientName, type Card, type MainGameAction, type MainGameView } from '@fgn/shared';
import { useRemainingMs } from '../Countdown';
import { IngredientIcon } from './IngredientIcon';

/**
 * THE TRADE TABLE, for the two players in it (it replaces the hand and buttons). Both sides are shown to both players: what each puts up (cards and VP). You change only your own side, by tapping
 * a card of your hand (puts it on the table or takes it back) and with the VP buttons; any change clears both Accepts. Both Accept = it happens (the active player spends 1 action point).
 * The server checks everything (a hand over the limit, VP you do not have) and says why when it cannot.
 */
interface Props {
  main: MainGameView;
  selfId: string;
  nameOf: (id: string) => string;
  hand: readonly Card[];
  serverNow: () => number;
  act: (action: MainGameAction) => void;
}

export function TradePanel({ main, selfId, nameOf, hand, serverNow, act }: Props) {
  const trade = main.trade!;
  const otherId = trade.initiatorId === selfId ? trade.partnerId : trade.initiatorId;
  const mine = trade.cards?.[selfId] ?? [], theirs = trade.cards?.[otherId] ?? [];
  const myVp = trade.vp[selfId] ?? 0, myVpTotal = main.players[selfId]?.vp ?? 0;
  const accepted = trade.accepted.includes(selfId), otherAccepted = trade.accepted.includes(otherId);
  const seconds = Math.ceil(useRemainingMs(trade.endsAt, serverNow) / 1000);
  const offer = (cardIds: number[], vp: number) => act({ type: 'tradeOffer', cardIds, vp });
  const onTable = new Set(mine.map((c) => c.id));
  const toggle = (id: number) => offer(onTable.has(id) ? [...onTable].filter((x) => x !== id) : [...onTable, id], myVp);
  const afterHand = hand.length - mine.length + theirs.length;

  const side = (title: string, cards: readonly Card[], vp: number, ok: boolean) => (
    <section className={`trade-side${ok ? ' accepted' : ''}`}>
      <h3>{title}{ok && <span className="trade-ok"> accepted</span>}</h3>
      <ul className="trade-cards">
        {cards.map((c) => <li key={c.id}><IngredientIcon id={c.ingredient} size={34} /><span>{ingredientName(c.ingredient)}</span></li>)}
        {cards.length === 0 && <li className="muted">no cards</li>}
      </ul>
      <p className="trade-vp">{vp} VP</p>
    </section>
  );

  return (
    <div className="trade-panel">
      <p className="trade-head"><strong>Trade with {nameOf(otherId)}</strong> <span className="table-clock">{seconds}s</span></p>
      <div className="trade-sides">
        {side('You offer', mine, myVp, accepted)}
        {side(`${nameOf(otherId)} offers`, theirs, trade.vp[otherId] ?? 0, otherAccepted)}
      </div>
      <p className="hand-info"><span>Tap your cards to put them on the table or take them back.</span></p>
      <ul className="hand-cards">
        {hand.map((c) => (
          <li key={c.id}>
            <button className={`hand-card${onTable.has(c.id) ? ' selected' : ''}`} onClick={() => toggle(c.id)} aria-pressed={onTable.has(c.id)}>
              <IngredientIcon id={c.ingredient} size={36} />
              <span>{ingredientName(c.ingredient)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="trade-vpbar">
        <button disabled={myVp <= 0} onClick={() => offer([...onTable], myVp - 1)} aria-label="Offer 1 VP less">-</button>
        <span>Your VP on the table: <strong>{myVp}</strong> of {myVpTotal}</span>
        <button disabled={myVp >= myVpTotal} onClick={() => offer([...onTable], myVp + 1)} aria-label="Offer 1 VP more">+</button>
      </div>
      {afterHand > HAND_LIMIT && <p className="table-error">Your hand would be over {HAND_LIMIT} cards after this trade.</p>}
      <div className="actions">
        <button className="primary" disabled={accepted} onClick={() => act({ type: 'tradeAccept' })}>{accepted ? 'Waiting…' : 'Accept'}</button>
        <button onClick={() => act({ type: 'tradeCancel' })}>{trade.initiatorId === selfId ? 'Cancel' : 'Decline'}</button>
      </div>
    </div>
  );
}
