import { useState } from 'react';
import { SHOP_PRICES, ingredientName, type Card, type MainGameAction, type ShopItem } from '@fgn/shared';
import { Sheet } from '../lobby/Sheet';
import { IngredientIcon } from './IngredientIcon';

/**
 * THE SHOP (free to open, on your own turn): +1 action, an extra card play (a play that costs no action point), and a swap (you give one of your cards and get a random card from another
 * player's hand; they cannot refuse). The server checks everything; this lists the items and what you can afford.
 */
interface Props { vp: number; hand: readonly Card[]; others: { id: string; name: string; handCount: number }[]; onBuy: (action: MainGameAction) => void; onClose: () => void }

const ITEMS: { item: ShopItem; name: string; text: string }[] = [
  { item: 'extraAction', name: '+1 action', text: 'One more action point this turn.' },
  { item: 'extraPlay', name: 'Extra card play', text: 'Play one more card this turn without spending an action point.' },
  { item: 'swap', name: 'Swap', text: 'Give one of your cards, get a random card from another player. They cannot refuse.' },
];

export function ShopSheet({ vp, hand, others, onBuy, onClose }: Props) {
  const [swap, setSwap] = useState<{ targetId?: string } | null>(null);
  const buy = (action: MainGameAction) => { onBuy(action); onClose(); };
  if (swap) {
    return (
      <Sheet title="Swap cards" onClose={onClose}>
        {swap.targetId === undefined ? (
          <>
            <p>Who do you want a random card from?</p>
            <ul className="players">
              {others.filter((o) => o.handCount > 0).map((o) => <li key={o.id}><span className="player-name">{o.name} ({o.handCount} cards)</span><button onClick={() => setSwap({ targetId: o.id })}>Choose</button></li>)}
            </ul>
          </>
        ) : (
          <>
            <p>Which of your cards do you give?</p>
            <ul className="hand-cards pick">
              {hand.map((c) => (
                <li key={c.id}><button className="hand-card" onClick={() => buy({ type: 'shop', item: 'swap', targetId: swap.targetId, cardId: c.id })}><IngredientIcon id={c.ingredient} size={44} /><span>{ingredientName(c.ingredient)}</span></button></li>
              ))}
            </ul>
          </>
        )}
        <button className="link" onClick={() => setSwap(null)}>Back</button>
      </Sheet>
    );
  }
  return (
    <Sheet title="Shop" onClose={onClose}>
      <p className="shop-vp">You have <strong>{vp} VP</strong></p>
      <ul className="shop-items">
        {ITEMS.map(({ item, name, text }) => {
          const price = SHOP_PRICES[item];
          const blocked = vp < price || (item === 'swap' && (hand.length === 0 || others.every((o) => o.handCount === 0)));
          return (
            <li key={item}>
              <div><strong>{name}</strong><p className="muted">{text}</p></div>
              <button className="primary" disabled={blocked} onClick={() => (item === 'swap' ? setSwap({}) : buy({ type: 'shop', item }))}>{price} VP</button>
            </li>
          );
        })}
      </ul>
      {vp === 0 && <p className="muted">Win VP in the mini-games between rounds.</p>}
    </Sheet>
  );
}
