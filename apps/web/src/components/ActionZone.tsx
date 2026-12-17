import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

const MIN_SHOW_MS = 2000; // the intro (the vignette with the text in the middle) lasts at least this long

/**
 * An action button drawn as a small tap zone. At the start it shows the same ghostly grey vignette block as the tap-game overlay with its text
 * in the middle, for at least 2 s or until the player taps it. After that the vignette is gone for good and only the text stays, at the bottom
 * centre of the zone, changing as the button's state changes (Pick up -> Put down). It is ALWAYS tappable, shown or not.
 * Each tap after the intro flashes the vignette briefly (0.4 s, very faint) as feedback.
 * `progress` (0..1) fills a thin bar above the text (reload / recovery). It ignores taps while `disabled`. `onPress` fires on touch-down; add
 * `onRelease` for hold buttons (sprint). `className` places it (`zone-action`: the right column; `zone-action-small`: the top of the right column).
 */
export function ActionZone({ label, onPress, onRelease, disabled = false, progress, className = 'zone-action', children }: {
  label: string;
  onPress: () => void;
  onRelease?: () => void;
  disabled?: boolean;
  progress?: number;
  className?: string;
  children?: ReactNode;
}) {
  const [intro, setIntro] = useState(true);
  const [flash, setFlash] = useState(0); // counts taps: each one restarts the tap flash
  const startedAt = useRef(Date.now());
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (onRelease) e.currentTarget.setPointerCapture(e.pointerId);
    setFlash((n) => n + 1);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setIntro(false), Math.max(0, startedAt.current + MIN_SHOW_MS - Date.now()));
    if (!disabled) onPress();
  };
  const up = (e: PointerEvent<HTMLDivElement>) => { e.stopPropagation(); onRelease?.(); };
  return (
    <div className={`action-zone ${className}${intro ? ' intro' : ''}`} role="button" aria-label={label} aria-disabled={disabled}
      onPointerDown={down} onPointerUp={onRelease ? up : undefined} onPointerCancel={onRelease ? up : undefined} onContextMenu={(e) => e.preventDefault()}>
      <div className="action-zone-glow" />
      {flash > 0 && !intro && <div key={flash} className="action-zone-flash" />}
      <span>{label}</span>
      {children}
      {progress !== undefined && progress < 1 && <div className="action-zone-bar"><div style={{ width: `${Math.round(Math.max(0, progress) * 100)}%` }} /></div>}
    </div>
  );
}
