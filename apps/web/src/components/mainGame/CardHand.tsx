import { useEffect, useRef, useState } from 'react';
import { ingredientName, type Card } from '@fgn/shared';
import { IngredientIcon } from './IngredientIcon';

/**
 * YOUR HAND as playing cards, one in focus in the middle with its neighbours fanned either side. Swipe LEFT / RIGHT to bring another card into focus, swipe UP a long way to play the focused
 * card (it costs an action point, so the distance is deliberately high), swipe DOWN to discard it. A swipe that does not reach the distance springs back and does nothing; tapping a
 * neighbour brings it into focus. The server still decides everything: this only sends `onPlay` / `onDiscard` and shows what the gesture would do while the finger is down.
 */
export const PLAY_DISTANCE = 150; // px the card must be dragged up to be played (about a third of a phone's height: no accidental plays)
export const DISCARD_DISTANCE = 110; // px dragged down to discard
const SWITCH_DISTANCE = 45; // px dragged sideways to change card
const LOCK = 12; // px before the gesture decides if it is sideways or up / down
const SPREAD = 3.3; // rem between neighbouring cards

interface Props {
  hand: readonly Card[];
  /** Does the player's recipe still need this ingredient (only such a card can be played)? */
  needed: (card: Card) => boolean;
  canPlay: boolean; // their turn, no trade open, and an action point (or a free play) left
  canDiscard: boolean;
  onPlay: (card: Card) => void;
  onDiscard: (card: Card) => void;
  /** A short message for the player ("not in your recipe"). */
  onNotice: (text: string) => void;
}

export function CardHand({ hand, needed, canPlay, canDiscard, onPlay, onDiscard, onNotice }: Props) {
  const [focusId, setFocusId] = useState<number | null>(hand[0]?.id ?? null);
  const [drag, setDrag] = useState<{ dx: number; dy: number; axis: 'x' | 'y' | null } | null>(null);
  const [leaving, setLeaving] = useState<{ id: number; dir: 1 | -1 } | null>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const known = useRef<number[]>(hand.map((c) => c.id));

  // A card you just drew comes into focus; if the focused card is gone, the nearest one does.
  useEffect(() => {
    const ids = hand.map((c) => c.id);
    const added = ids.filter((id) => !known.current.includes(id));
    if (added.length) setFocusId(added[added.length - 1]);
    else if (focusId === null || !ids.includes(focusId)) {
      const gone = known.current.indexOf(focusId ?? -1);
      setFocusId(ids[Math.min(Math.max(0, gone), ids.length - 1)] ?? null);
    }
    known.current = ids;
    if (leaving && !ids.includes(leaving.id)) setLeaving(null);
  }, [hand]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!leaving) return; const id = setTimeout(() => setLeaving(null), 700); return () => clearTimeout(id); }, [leaving]); // (a refused action: the card comes back)

  const focus = Math.max(0, hand.findIndex((c) => c.id === focusId));
  const focused = hand[focus] ?? null;

  const down = (e: React.PointerEvent, id: number) => {
    if (leaving) return;
    start.current = { x: e.clientX, y: e.clientY, id };
    setDrag({ dx: 0, dy: 0, axis: null });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    setDrag((d) => ({ dx, dy, axis: d?.axis ?? (Math.hypot(dx, dy) < LOCK ? null : Math.abs(dx) > Math.abs(dy) ? 'x' : 'y') }));
  };
  const up = () => {
    const s = start.current, d = drag;
    start.current = null;
    setDrag(null);
    if (!s || !d) return;
    const tapped = Math.hypot(d.dx, d.dy) < LOCK;
    if (tapped) { if (s.id !== focused?.id) setFocusId(s.id); return; } // (a tap on a neighbour)
    if (d.axis === 'x') {
      if (Math.abs(d.dx) >= SWITCH_DISTANCE) setFocusId(hand[Math.min(hand.length - 1, Math.max(0, focus + (d.dx < 0 ? 1 : -1)))].id);
    } else if (d.axis === 'y' && focused && s.id === focused.id) {
      if (d.dy <= -PLAY_DISTANCE) {
        if (!canPlay) onNotice('You can only play on your turn, with an action point');
        else if (!needed(focused)) onNotice('Not in your recipe: swipe it down to discard');
        else { setLeaving({ id: focused.id, dir: -1 }); onPlay(focused); }
      } else if (d.dy >= DISCARD_DISTANCE) {
        if (!canDiscard) onNotice('You can only discard on your turn, with an action point');
        else { setLeaving({ id: focused.id, dir: 1 }); onDiscard(focused); }
      }
    }
  };

  const up_ = drag?.axis === 'y' ? -drag.dy : 0; // how far up (negative: down)
  const hint = !focused || drag?.axis !== 'y' ? null
    : up_ > 20 ? (!canPlay ? 'Not your turn' : !needed(focused) ? 'Not in your recipe' : up_ >= PLAY_DISTANCE ? 'Release to PLAY' : 'Keep going to play')
    : up_ < -20 ? (!canDiscard ? 'Not your turn' : -up_ >= DISCARD_DISTANCE ? 'Release to DISCARD' : 'Keep going to discard') : null;
  const ready = !!hint && (hint.startsWith('Release'));

  return (
    <div className="card-hand" aria-label="Your hand">
      <p className={`card-hint${hint ? ' show' : ''}${ready ? ' ready' : ''}${hint === 'Release to DISCARD' ? ' discard' : ''}`}>{hint ?? ' '}</p>
      <div className="card-fan" style={{ touchAction: 'none' }} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = null; setDrag(null); }}>
        {hand.map((c, i) => {
          const o = i - focus, isFocus = o === 0;
          const dragging = isFocus && drag?.axis === 'y';
          const slide = drag?.axis === 'x' ? drag.dx : 0; // (the whole fan follows a sideways drag)
          let transform = `translateX(calc(${o * SPREAD}rem + ${slide * 0.5}px)) translateY(${isFocus ? 0 : Math.abs(o) * 0.5}rem) rotate(${o * 4}deg) scale(${isFocus ? 1 : 0.82})`;
          if (dragging) transform = `translateY(${drag.dy}px) rotate(${drag.dy * 0.02}deg) scale(1.04)`;
          if (leaving?.id === c.id) transform = `translateY(${leaving.dir * 260}px) scale(0.9)`;
          const need = needed(c);
          return (
            <button key={c.id} className={`play-card${isFocus ? ' focus' : ''}${need ? ' need' : ''}${dragging ? ' dragging' : ''}${leaving?.id === c.id ? ' leaving' : ''}`}
              style={{ transform, zIndex: 10 - Math.abs(o), opacity: Math.abs(o) > 2 ? 0 : leaving?.id === c.id ? 0 : 1, pointerEvents: Math.abs(o) > 2 ? 'none' : 'auto' }}
              onPointerDown={(e) => down(e, c.id)} aria-label={`${ingredientName(c.ingredient)}${need ? ', in your recipe' : ''}`}>
              <span className="pc-corner">{ingredientName(c.ingredient)}</span>
              <IngredientIcon id={c.ingredient} size={66} />
              <span className="pc-name">{ingredientName(c.ingredient)}</span>
              {need && <span className="pc-need">In your recipe</span>}
              <span className="pc-corner pc-corner-b">{ingredientName(c.ingredient)}</span>
            </button>
          );
        })}
        {hand.length === 0 && <p className="hand-empty">No cards in hand</p>}
      </div>
      <p className="card-help">{hand.length > 1 ? `Swipe sideways for another card · ${focus + 1} of ${hand.length}` : ' '}<br />Swipe up to play · swipe down to discard</p>
    </div>
  );
}
