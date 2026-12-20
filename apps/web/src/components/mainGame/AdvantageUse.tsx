import { ADVANTAGE_INFO, ingredientName, type IngredientId, type MainGameAction, type MainGameView, type RoomState } from '@fgn/shared';
import { useRemainingMs } from '../Countdown';
import { IngredientIcon } from './IngredientIcon';

/**
 * THE INSTANT ADVANTAGE, right after the roulette (room.advantage.stage === 'use'): the winner performs it before the turns start. They choose what it needs (a player to steal from, an ingredient in someone's bowl, an
 * ingredient in the discard pile); everyone else sees who is doing what. Over the table scene, in the same cream panel as the roulette. If the winner is too slow the server forfeits it.
 */
interface Props {
  room: RoomState;
  main: MainGameView;
  selfId: string | null;
  serverNow: () => number;
  nameOf: (id: string) => string;
  act: (action: MainGameAction) => void;
  error: string | null; // the server's reason when it refused (the table's own error line is not on screen during this step)
}

export function AdvantageUse({ room, main, selfId, serverNow, nameOf, act, error }: Props) {
  const adv = room.advantage!;
  const pending = main.pending;
  const seconds = Math.ceil(useRemainingMs(adv.endsAt, serverNow) / 1000);
  const mine = !!pending && pending.playerId === selfId;
  const info = ADVANTAGE_INFO[adv.kind];
  const others = main.order.filter((id) => id !== selfId);
  const discardKinds = [...new Set(main.discard)] as IngredientId[];
  const use = (a: Omit<Extract<MainGameAction, { type: 'useAdvantage' }>, 'type'>) => act({ type: 'useAdvantage', ...a });

  if (!mine) {
    return (
      <div className="advantage-overlay use" role="status" aria-live="polite">
        <div className="advantage-panel"><h2>{pending ? `${nameOf(pending.playerId)} is using ${info.name}` : 'Getting ready…'}</h2><p className="muted">{seconds}s</p></div>
      </div>
    );
  }
  return (
    <div className="advantage-overlay use mine">
      <div className="advantage-panel">
        <h2>Your advantage: {info.name} <span className="table-clock">{seconds}s</span></h2>
        <p>{info.text}</p>
        {error && <p className="error">{error}</p>}
        {adv.kind === 'stealChosen' && (
          <ul className="players">
            {others.map((id) => <li key={id}><span className="player-name">{nameOf(id)} ({main.players[id]?.handCount ?? 0} cards)</span><button className="primary" disabled={(main.players[id]?.handCount ?? 0) === 0} onClick={() => use({ advantage: 'stealChosen', targetId: id })}>Steal</button></li>)}
          </ul>
        )}
        {adv.kind === 'stealIngredient' && others.map((id) => (
          <section key={id} className="adv-bowl">
            <h3>{nameOf(id)}'s bowl</h3>
            {(main.players[id]?.bowl.length ?? 0) === 0 ? <p className="muted">Nothing played yet.</p> : (
              <ul className="hand-cards pick">
                {main.players[id].bowl.map((ing, i) => <li key={i}><button className="hand-card" onClick={() => use({ advantage: 'stealIngredient', targetId: id, ingredient: ing })}><IngredientIcon id={ing} size={36} /><span>{ingredientName(ing)}</span></button></li>)}
              </ul>
            )}
          </section>
        ))}
        {adv.kind === 'fromDiscard' && (discardKinds.length === 0 ? <p className="muted">The discard pile is empty.</p> : (
          <ul className="hand-cards pick">
            {discardKinds.map((ing) => <li key={ing}><button className="hand-card" onClick={() => use({ advantage: 'fromDiscard', ingredient: ing })}><IngredientIcon id={ing} size={36} /><span>{ingredientName(ing)}</span></button></li>)}
          </ul>
        ))}
      </div>
    </div>
  );
}
