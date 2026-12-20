import { useEffect, useMemo, useRef } from 'react';
import { Confetti, type ConfettiHandle } from './Confetti';
import { ADVANTAGES, ADVANTAGE_INFO, type RoomState } from '@fgn/shared';

/**
 * THE ADVANTAGE ROULETTE (phase 'advantage', after a mini-game's results): a strip of the six advantages scrolls past a marker and slows onto the one the winner (or the winning team) won. The server decided it
 * already (`room.advantage`); this only shows it, timed on the server's clock so every phone lands at the same moment. The card it lands on says what it is; there is no other text.
 */
const SPIN_SECONDS = 4.4;
const LAPS = 5;
const PITCH_REM = 9; // the width of a cell plus its gap
const ease = (k: number) => 1 - Math.pow(1 - k, 3);

export function AdvantageRoulette({ room, serverNow }: { room: RoomState; serverNow: () => number; selfId?: string | null }) {
  const adv = room.advantage!;
  const reel = useRef<HTMLUListElement>(null);
  const confetti = useRef<ConfettiHandle>(null);
  const popped = useRef(false);
  const cells = useMemo(() => Array.from({ length: ADVANTAGES.length * (LAPS + 1) }, (_, i) => ADVANTAGES[i % ADVANTAGES.length]), []);
  const landAt = ADVANTAGES.length * LAPS + ADVANTAGES.indexOf(adv.kind);
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      const t = (serverNow() - adv.startsAt) / 1000;
      const x = landAt * ease(Math.max(0, Math.min(1, t / SPIN_SECONDS)));
      if (reel.current) reel.current.style.transform = `translateX(calc(${-x * PITCH_REM}rem - ${PITCH_REM / 2 - 0.3}rem))`;
      if (!popped.current && t >= SPIN_SECONDS) { popped.current = true; if (t < SPIN_SECONDS + 2.5) confetti.current?.pop(); } // (once, as it lands: a phone that joins late does not pop it)
      raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [adv.startsAt, landAt, serverNow]);
  const team = adv.winnerIds.length > 1;
  return (
    <div className="advantage-overlay" role="status" aria-live="polite">
      <Confetti ref={confetti} />
      <div className="advantage-panel">
        <h2>{team ? 'The winning team gets an advantage' : 'The winner gets an advantage'}</h2>
        <div className="advantage-window">
          <ul className="advantage-reel" ref={reel}>
            {cells.map((id, i) => <li key={i}>{ADVANTAGE_INFO[id].name}</li>)}
          </ul>
          <span className="advantage-marker" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
