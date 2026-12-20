import { forwardRef, useImperativeHandle, useRef } from 'react';

/**
 * CONFETTI popping on the whole screen: call `pop()` on the ref and two party poppers (bottom left and bottom right) shoot pieces up and inwards, which tumble down. Drawn on one canvas over everything
 * (it ignores touches) in the game's colors; it removes itself when the last piece has fallen. It makes nothing at all for players who asked for less motion.
 */
export interface ConfettiHandle { pop: () => void }

const COLORS = ['#d9667f', '#7fe0c0', '#fbf1e2', '#ffd166', '#d4453f', '#ffffff'];
interface Piece { x: number; y: number; vx: number; vy: number; w: number; h: number; rot: number; spin: number; color: string; life: number }

export const Confetti = forwardRef<ConfettiHandle>(function Confetti(_props, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pieces = useRef<Piece[]>([]);
  const raf = useRef(0);
  useImperativeHandle(ref, () => ({
    pop() {
      const c = canvas.current;
      if (!c || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.floor(window.innerWidth * dpr); c.height = Math.floor(window.innerHeight * dpr);
      const W = window.innerWidth, H = window.innerHeight, u = Math.min(W, H) / 400; // (CSS pixels; sizes and speeds scale with the screen)
      for (const side of [0, 1]) {
        for (let i = 0; i < 70; i++) {
          const angle = (side === 0 ? -1 : 1) * 0 + (-Math.PI / 2) + (side === 0 ? 1 : -1) * (0.25 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.25; // up and towards the middle
          const speed = (13 + Math.random() * 11) * u;
          pieces.current.push({
            x: side === 0 ? W * 0.04 : W * 0.96, y: H * 0.95, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
            w: (6 + Math.random() * 6) * u, h: (4 + Math.random() * 5) * u, rot: Math.random() * Math.PI * 2, spin: (Math.random() - 0.5) * 0.4,
            color: COLORS[Math.floor(Math.random() * COLORS.length)], life: 0,
          });
        }
      }
      cancelAnimationFrame(raf.current);
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      let last = performance.now();
      const frame = (now: number) => {
        const k = Math.min(3, Math.max(0.2, (now - last) / 16.667)); // (time in 60 Hz frames: the same speed on a 120 Hz phone)
        last = now;
        ctx.clearRect(0, 0, W, H);
        const next: Piece[] = [];
        for (const p of pieces.current) {
          p.life += k;
          p.vy += 0.27 * u * k; // gravity
          p.vx *= Math.pow(0.99, k); p.vy *= Math.pow(0.99, k); // air
          p.x += p.vx * k; p.y += p.vy * k; p.rot += p.spin * k;
          if (p.y > H + 40 || p.life > 240) continue;
          next.push(p);
          ctx.save();
          ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.abs(Math.cos(p.life * 0.15 + p.spin * 9)) * 0.8 + 0.2); // (tumbling)
          ctx.fillStyle = p.color; ctx.globalAlpha = Math.min(1, (240 - p.life) / 50);
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
        pieces.current = next;
        if (next.length) raf.current = requestAnimationFrame(frame); else ctx.clearRect(0, 0, W, H);
      };
      raf.current = requestAnimationFrame(frame);
    },
  }), []);
  return <canvas ref={canvas} className="confetti" aria-hidden="true" />;
});
