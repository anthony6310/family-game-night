import { useEffect, useRef, useState, type PointerEvent } from 'react';

/** A direction on the ground (x = east, z = south), each -1..1. Used for steering a ball and for panning a camera. */
export interface Steer {
  x: number;
  z: number;
}

const RADIUS = 56; // how far (px) you drag for full speed
const LOOK_PX_PER_SEC = 150; // a look stick held at the rim turns like dragging this many pixels a second (about 1 radian a second)

interface Stick {
  originX: number; // (relative to the zone)
  originY: number;
  knobX: number;
  knobY: number;
}

/**
 * A "floating" joystick that is ALWAYS drawn (a ghostly grey ring, see `.stick-base`), so a player can see what to do. It lives in a zone (a
 * CSS class: the whole screen by default, or `zone-move` / `zone-look` for the split layouts). With no finger down it rests near the bottom of
 * its zone, favouring `rest` (left for movement sticks, right for camera sticks). Touch anywhere in the zone and the stick jumps under your
 * finger; drag to steer, release and it goes back to rest. It works with a mouse too.
 *
 * Two kinds: a steering stick reports a direction through `onChange` (null on release); a look stick (`onTurn`) is a real stick too: for as
 * long as it is held off-centre it keeps calling `onTurn(dx, dy)` every frame with the pixels-worth of drag for that frame (so the camera keeps
 * turning while you hold a direction, faster the further you push, and stops when you let go or return to the centre).
 */
export function Joystick({ onChange, onTurn, className = '', rest = 'left', disabled = false }: {
  onChange?: (value: Steer | null) => void;
  onTurn?: (dx: number, dy: number) => void;
  className?: string;
  rest?: 'left' | 'right';
  disabled?: boolean;
}) {
  const [stick, setStick] = useState<Stick | null>(null);
  const activePointer = useRef<number | null>(null);
  const held = useRef({ x: 0, y: 0 }); // the look stick's current push, -1..1
  const turnRef = useRef(onTurn);
  turnRef.current = onTurn;
  const looks = Boolean(onTurn);

  useEffect(() => {
    if (!looks) return;
    let raf = 0, prev = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      const { x, y } = held.current;
      if (x !== 0 || y !== 0) turnRef.current?.(x * LOOK_PX_PER_SEC * dt, y * LOOK_PX_PER_SEC * dt);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); held.current = { x: 0, y: 0 }; };
  }, [looks]);

  const local = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (disabled || activePointer.current !== null) return; // one finger only
    activePointer.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId); // keep getting moves even if the finger leaves the box
    const p = local(e);
    setStick({ originX: p.x, originY: p.y, knobX: p.x, knobY: p.y });
    onChange?.({ x: 0, z: 0 });
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== activePointer.current || !stick) return;
    const p = local(e);
    const dx = p.x - stick.originX;
    const dy = p.y - stick.originY;
    const length = Math.hypot(dx, dy);
    const strength = Math.min(1, length / RADIUS); // 0 at the centre, 1 at the rim and beyond
    const ux = length > 0 ? dx / length : 0;
    const uy = length > 0 ? dy / length : 0;
    setStick({ ...stick, knobX: stick.originX + ux * strength * RADIUS, knobY: stick.originY + uy * strength * RADIUS });
    onChange?.({ x: ux * strength, z: uy * strength }); // screen up = north = negative z
    held.current = { x: ux * strength, y: uy * strength };
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== activePointer.current) return;
    activePointer.current = null;
    held.current = { x: 0, y: 0 };
    setStick(null);
    onChange?.(null);
  }

  return (
    <div className={`joystick-zone ${className}${disabled ? ' disabled' : ''}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()}>
      {stick ? (
        <>
          <div className="stick-base active" style={{ left: stick.originX, top: stick.originY }} />
          <div className="stick-knob active" style={{ left: stick.knobX, top: stick.knobY }} />
        </>
      ) : (
        <>
          <div className={`stick-base rest-${rest}`} />
          <div className={`stick-knob rest-${rest}`} />
        </>
      )}
    </div>
  );
}
