import { useEffect, useState } from 'react';

/** Rounds whose overlay has already played (so it never replays if the screen re-renders or remounts mid-round). */
const played = new Set<string>();

const MIN_SHOW_MS = 2000; // an overlay stays at least this long once it appears
const IDLE_MS = 2000; // zone overlay: this long without a tap brings it back as a hint

/**
 * A vignette over the whole screen ("Tap to jump") telling the player the entire screen is one big tap target. Purely visual: it
 * ignores pointer events, so every tap goes through to the game underneath.
 *  - Full-screen tap games (`label`): plays ONCE per round, at the start: fades in (~2 s), holds a moment, then fades out.
 *  - Tap-zone games (`zones`): one block per zone, side by side, each labelled with its control. It appears at the start and stays
 *    (at least 2 s) until the player taps; it fades away on the tap, and comes back after 2 s without a tap as a reminder.
 * `active` is when the round is live; `roundKey` identifies the round.
 */
export default function TapOverlay({ label, zones, active, roundKey }: { label?: string; zones?: string[]; active: boolean; roundKey: string | number }) {
  const [show, setShow] = useState(false);
  if (!zones && active && !show && !played.has(String(roundKey))) { played.add(String(roundKey)); setShow(true); }
  if (zones) return <ZoneOverlay zones={zones} active={active} />;
  if (!show) return null;
  return (
    <div className="tap-overlay" aria-hidden="true">
      <span>{label}</span>
    </div>
  );
}

function ZoneOverlay({ zones, active }: { zones: string[]; active: boolean }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!active) { setVisible(false); return; }
    let shownAt = Date.now(), shown = true, hideT = 0, idleT = 0;
    const show = () => { shown = true; shownAt = Date.now(); setVisible(true); };
    const hide = () => { shown = false; setVisible(false); };
    const armIdle = () => { clearTimeout(idleT); idleT = window.setTimeout(show, IDLE_MS); };
    const onTap = () => {
      if (shown) { // the minimum show time first, then away
        clearTimeout(hideT);
        hideT = window.setTimeout(hide, Math.max(0, shownAt + MIN_SHOW_MS - Date.now()));
      }
      armIdle();
    };
    const first = window.setTimeout(() => setVisible(true), 0); // (so the first fade-in animates)
    window.addEventListener('pointerdown', onTap, true);
    return () => { clearTimeout(first); clearTimeout(hideT); clearTimeout(idleT); window.removeEventListener('pointerdown', onTap, true); };
  }, [active]);
  return (
    <div className={`tap-overlay zoned${visible ? ' on' : ''}`} aria-hidden="true">
      {zones.map((z) => <div key={z} className="tap-overlay-zone"><span>{z}</span></div>)}
    </div>
  );
}
