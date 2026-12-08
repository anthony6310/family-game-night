import type { SoundFn } from './snowSounds';
import { R, clank, noise, tone } from './synth';
import { playNote, type InstrumentId } from './themeModel';

/**
 * A sound described as DATA: a stack of layers (filtered noise, glided tones, metal clangs) and a few settings for the whole sound. It is exactly what the Broadside sound designer page
 * exports, so a sound made there is pasted in here as it is. A layer can repeat itself many times (crackles, debris, a ratchet), and a muted layer is simply left out.
 */
export interface DesignLayer {
  kind: 'noise' | 'tone' | 'metal';
  type: string; // noise: the filter's type; tone: the wave
  f: number; f2: number; q: number; g: number; dur: number; att: number; delay: number;
  vibRate: number; vibDepth: number;
  count: number; spread: number; regular: boolean; accel: number; jit: number; gvar: number;
  instrument?: string; // tone only: an instrument (see themeModel.ts) instead of a plain wave
  mute?: boolean;
}
export interface DesignMacro { volume: number; pitch: number; stretch: number; toneCut: number; echoTime: number; echoFeedback: number; echoMix: number }
export interface Design { macro: DesignMacro; layers: Partial<DesignLayer>[] }

const FULL: Omit<DesignLayer, 'kind'> = { type: 'lowpass', f: 440, f2: 0, q: 0.7, g: 0.3, dur: 0.3, att: 0.005, delay: 0, vibRate: 0, vibDepth: 0, count: 1, spread: 0.5, regular: false, accel: 0, jit: 0, gvar: 0 };

/** Makes the sound function for a design. `strengthScale` (optional) says how the 0..1 strength scales the whole sound (as the older hand-written sounds did). */
export function designed(d: Design, strengthScale?: (strength: number) => number): SoundFn {
  return (ctx, out, t, strength) => {
    const { pitch, stretch, volume, toneCut, echoMix, echoTime, echoFeedback } = d.macro;
    const input = ctx.createGain();
    input.gain.value = volume * (strengthScale ? strengthScale(strength) : 1);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = toneCut; lp.Q.value = 0.5;
    input.connect(lp); lp.connect(out);
    if (echoMix > 0) {
      const delay = ctx.createDelay(1.5), feedback = ctx.createGain(), wet = ctx.createGain();
      delay.delayTime.value = echoTime; feedback.gain.value = echoFeedback; wet.gain.value = echoMix;
      lp.connect(delay); delay.connect(feedback); feedback.connect(delay); delay.connect(wet); wet.connect(out);
    }
    for (const part of d.layers) {
      const l = { ...FULL, kind: 'noise', ...part } as DesignLayer;
      if (l.mute) continue;
      const n = Math.max(1, Math.round(l.count)), step = (l.spread * stretch) / n;
      for (let i = 0; i < n; i++) {
        const jf = 1 + (Math.random() * 2 - 1) * l.jit, gain = l.g * (1 - Math.random() * l.gvar);
        const at = l.delay * stretch + (n === 1 ? 0 : l.regular ? i * step * (1 - (l.accel * i) / n) : Math.random() * l.spread * stretch);
        const f = l.f * pitch * jf, f2 = l.f2 ? l.f2 * pitch * jf : undefined, dur = Math.max(0.01, l.dur * stretch), att = Math.max(0.0005, l.att * stretch);
        if (l.kind === 'noise') noise(ctx, input, t + at, { type: l.type as BiquadFilterType, f, f2, q: l.q, g: gain, dur, att });
        else if (l.kind === 'tone' && l.instrument && l.instrument !== 'wave') playNote(ctx, input, t + at, l.instrument as InstrumentId, 69 + 12 * Math.log2(f / 440), dur, gain * 0.12, l.att >= 0.01 ? l.att : 0, 1);
        else if (l.kind === 'tone') tone(ctx, input, t + at, { type: l.type as OscillatorType, f, f2, dur, g: gain, att, vib: l.vibRate > 0 ? [l.vibRate, l.vibDepth] : undefined });
        else clank(ctx, input, t + at, f, gain, dur);
      }
    }
    void R;
  };
}
