// EXAMPLE game-config.ts: Broadside Battle's (a finished one, to copy the conventions from). A new game's config is written the same way: see SKILL.md, step 2.
import { L, N, T, M, baseMacro, type Bed, type GameConfig, type Kind, type Layer, type Macro } from './layers';

const ORIGINAL: Record<string, { label: string; about: string; layers: Layer[] }> = {
  wickLight: { label: 'Wick lights', about: 'the match strike when you press fire', layers: [
    N('hiss', 'highpass', 4200, 0.22, 0.18, { q: 0.9 }), N('sizzle', 'bandpass', 5200, 0.12, 0.7, { q: 0.7, delay: 0.06 }),
    N('crackles', 'highpass', 3600, 0.18, 0.02, { q: 0.8, att: 0.001, delay: 0.05, count: 8, spread: 0.5, jit: 0.33, gvar: 0.7 })] },
  wickBurn: { label: 'Wick burning', about: 'the one second of tension before the boom (now 0.7 s of wick)', layers: [
    N('rising fizz', 'bandpass', 2500, 0.2, 1.0, { f2: 7500, q: 0.9, att: 0.4 }),
    N('crackles', 'highpass', 4800, 0.18, 0.02, { q: 0.8, att: 0.001, delay: 0.3, count: 16, spread: 0.7, jit: 0.33, gvar: 0.7 })] },
  cannonBoom: { label: 'Cannon fires', about: 'the boom: a thump that drops away, a rumble, a crack and three echoes', layers: [
    T('thump', 'sine', 95, 26, 0.7, 0.95, { att: 0.012 }), N('rumble', 'lowpass', 320, 0.8, 0.9, { att: 0.004 }), N('crack', 'bandpass', 1800, 0.5, 0.09, { q: 0.8, att: 0.001 }),
    N('echo 1', 'lowpass', 260, 0.28, 0.5, { att: 0.03, delay: 0.2 }), N('echo 2', 'lowpass', 260, 0.14, 0.5, { att: 0.03, delay: 0.42 }), N('echo 3', 'lowpass', 260, 0.093, 0.5, { att: 0.03, delay: 0.7 })] },
  reloadChain: { label: 'Reloading', about: 'chain winch that speeds up, a rattle of links and a last iron clank', layers: [
    N('ratchet click', 'bandpass', 2600, 0.25, 0.03, { q: 4, att: 0.001, count: 12, spread: 0.9, regular: true, accel: 0.48 }),
    T('ratchet tone', 'square', 700, 0, 0.06, 0.02, { att: 0.001, count: 12, spread: 0.9, regular: true, accel: 0.48 }),
    N('chain hiss', 'highpass', 5000, 0.07, 0.8, { att: 0.1 }), M('link rattle', 2500, 0.35, 0.08, { delay: 0.8, count: 7, spread: 0.315, regular: true, jit: 0.28 }), M('iron clank', 1500, 0.9, 0.2, { delay: 1.15 })] },
  readyClang: { label: 'Ready to fire', about: 'two shrill metal strikes when the cannon can fire again', layers: [M('clang 1', 2900, 1, 0.14), M('clang 2', 4300, 1, 0.18, { delay: 0.08 })] },
  shipHit: { label: 'Ball hits enemy ship', about: 'a big crash with wood and rubble raining down', layers: [
    T('blast', 'sine', 110, 32, 0.9, 0.9, { att: 0.005 }), N('crash', 'lowpass', 900, 1, 0.9, { att: 0.002 }), N('crack', 'bandpass', 1800, 0.7, 0.3, { q: 0.7, att: 0.001 }),
    N('debris knocks', 'bandpass', 850, 0.3, 0.06, { q: 2, att: 0.001, delay: 0.08, count: 20, spread: 1, jit: 0.65, gvar: 0.7 }),
    T('wood tick', 'triangle', 300, 125, 0.12, 0.07, { att: 0.001, delay: 0.08, count: 8, spread: 1, jit: 0.4 }), N('long rumble', 'lowpass', 250, 0.35, 1.2, { att: 0.1, delay: 0.15 })] },
  hitReceived: { label: 'Your ship is hit', about: 'a shockwave, a wooden crunch, a long rumble and falling debris', layers: [
    T('shockwave', 'sine', 60, 28, 0.99, 0.8, { att: 0.01 }), N('body', 'lowpass', 400, 0.88, 0.6), N('crunch top', 'highpass', 2200, 0.44, 0.1, { att: 0.001 }),
    N('crunch mid', 'bandpass', 500, 0.7, 0.5, { q: 0.8, att: 0.003 }), N('long rumble', 'lowpass', 200, 0.5, 1.5, { att: 0.1, delay: 0.2 }),
    N('debris knocks', 'bandpass', 850, 0.25, 0.06, { q: 2, att: 0.001, delay: 0.15, count: 14, spread: 1, jit: 0.65, gvar: 0.7 })] },
  seaSplash: { label: 'Ball misses (sea)', about: 'a low gloop and a wash of water', layers: [
    T('gloop', 'sine', 95, 42, 0.55, 0.4, { att: 0.006 }), N('wash', 'bandpass', 2200, 0.55, 0.9, { f2: 450, q: 0.7 }), N('body', 'lowpass', 350, 0.5, 0.6)] },
  whaleBlocked: { label: 'Ball hits the whale', about: 'a heavy smack', layers: [
    N('smack', 'bandpass', 800, 0.9, 0.18, { q: 0.9, att: 0.002 }), T('thud', 'sine', 110, 45, 0.7, 0.4, { att: 0.004 }), N('body', 'lowpass', 300, 0.5, 0.4, { delay: 0.04 })] },
  whaleRumble: { label: 'Whale rumble', about: '2.2 s of low noise swelling in before the big breach', layers: [
    N('rumble', 'lowpass', 150, 0.9, 2.2, { q: 1, att: 1.4 }), T('sub wobble', 'sine', 38, 30, 0.5, 2.2, { att: 1.4, vibRate: 7, vibDepth: 3 })] },
  whaleSpout: { label: 'Whale spout', about: 'an airy gust from the blow-hole', layers: [N('air', 'highpass', 1800, 0.35, 1.3, { q: 0.5, att: 0.4 }), N('breath', 'lowpass', 300, 0.3, 1.0, { att: 0.2 })] },
  whaleSplash: { label: 'Whale big splash', about: 'a huge sweep of water with a deep boom under it (the lightning lands with it)', layers: [
    N('wave wash', 'bandpass', 3000, 0.8, 1.9, { f2: 300, q: 0.7, att: 0.04 }), T('deep boom', 'sine', 60, 30, 0.7, 1.2, { att: 0.01 })] },
};

const lay = (o: Partial<Layer> & { kind: Kind }) => L(o);
const CONFIGURED: Record<string, { macro: Macro; layers: Layer[] }> = {
  cannonBoom: { macro: { volume: 1.72, pitch: 0.92, stretch: 1, toneCut: 784.3, echoTime: 0.42, echoFeedback: 0.09, echoMix: 0.15 }, layers: [
    lay({ kind: 'noise', name: 'rumble', type: 'lowpass', f: 117.8, q: 12.4, g: 1.23, dur: 0.56, att: 0.005, count: 4, spread: 0.3, regular: true }),
    lay({ kind: 'noise', name: 'echo 1', type: 'lowpass', f: 195, g: 1.3, dur: 0.625, att: 0.0375, delay: 0.25 }),
    lay({ kind: 'noise', name: 'echo 2', type: 'lowpass', f: 195, g: 0.5, dur: 0.625, att: 0.0375, delay: 0.525 }),
    lay({ kind: 'noise', name: 'echo 3', type: 'lowpass', f: 195, g: 0.2, dur: 0.625, att: 0.0375, delay: 0.875 }),
    lay({ kind: 'noise', name: 'long noise sweep', type: 'lowpass', f: 11990, f2: 634, q: 0.1, g: 1.13, dur: 2.48, att: 0.00099 }),
    lay({ kind: 'tone', name: 'sub tone', type: 'sine', f: 46.37, g: 0.58, dur: 3, att: 0.0005, spread: 0.02 })] },
  wickLight: { macro: { volume: 0.95, pitch: 1.79, stretch: 1, toneCut: 19990, echoTime: 0.2, echoFeedback: 0.3, echoMix: 0 }, layers: [
    lay({ kind: 'noise', name: 'hiss', type: 'highpass', f: 5460, q: 0.9, g: 0.22, dur: 0.1404, att: 0.0039 }),
    lay({ kind: 'noise', name: 'sizzle', type: 'bandpass', f: 6760, q: 0.7, g: 0.12, dur: 0.546, att: 0.0039, delay: 0.0468 }),
    lay({ kind: 'noise', name: 'sharp top', type: 'highpass', f: 5200, q: 0.8, g: 0.18, dur: 0.08, att: 0.001 })] },
  wickBurn: { macro: { volume: 0.95, pitch: 1, stretch: 1, toneCut: 20000, echoTime: 0.2, echoFeedback: 0.3, echoMix: 0 }, layers: [
    lay({ kind: 'noise', name: 'rising fizz', type: 'bandpass', f: 3250, f2: 9750, q: 0.9, g: 0.2, dur: 0.78, att: 0.312 }),
    lay({ kind: 'noise', name: 'sharp top', type: 'highpass', f: 5200, q: 0.8, g: 0.18, dur: 0.08, att: 0.001 })] },
  shipHit: { macro: { volume: 1, pitch: 1, stretch: 1, toneCut: 6000, echoTime: 0.19, echoFeedback: 0.3, echoMix: 0.18 }, layers: [
    lay({ kind: 'tone', name: 'blast', type: 'sine', f: 65.81, f2: 24, g: 0.72, dur: 1.8, att: 0.001338, spread: 0.625 }),
    lay({ kind: 'noise', name: 'crash', type: 'bandpass', f: 675, q: 0.7, g: 0.12, dur: 1.125, att: 0.0025, spread: 0.625 }),
    lay({ kind: 'noise', name: 'debris knocks', type: 'lowpass', f: 616.3, f2: 579, q: 1.7, g: 0.38, dur: 0.35, att: 0.00277, delay: 0.41, count: 6, spread: 0.58, jit: 0.8, gvar: 0.96 }),
    lay({ kind: 'noise', name: 'long rumble', type: 'lowpass', f: 729, q: 0.1, g: 0.55, dur: 1.75, att: 0.0005, spread: 0.625 })] },
  seaSplash: { macro: { volume: 0.71, pitch: 0.61, stretch: 2.13, toneCut: 20000, echoTime: 0.6, echoFeedback: 0.29, echoMix: 0 }, layers: [
    lay({ kind: 'noise', name: 'wash', type: 'bandpass', f: 2200, f2: 450, q: 0.7, g: 0.51, dur: 1.49, att: 0.00308 }),
    lay({ kind: 'noise', name: 'body', type: 'lowpass', f: 350, q: 0.7, g: 0.5, dur: 0.6, att: 0.005 })] },
  reloadChain: { macro: baseMacro(), layers: [
    lay({ kind: 'noise', name: 'ratchet click', type: 'bandpass', f: 2600, q: 4, g: 0.25, dur: 0.03, att: 0.001, count: 12, spread: 0.9, regular: true, accel: 0.48 }),
    lay({ kind: 'metal', name: 'iron clank', type: 'sine', f: 1478, g: 0.26, dur: 0.8, att: 0.0008, delay: 1.15 })] },
};
const IN_GAME = new Set(['cannonBoom', 'wickLight', 'wickBurn', 'reloadChain', 'shipHit', 'seaSplash']);
const BED = { label: 'Sea ambience', about: 'the quiet looping sea under the battle (press Start, it runs until you stop it)' };
const bedA = (): Bed => ({ f: 700, q: 0.5, level: 0.2, lfo1Rate: 0.22, lfo1Depth: 0.12, lfo2Rate: 0.13, lfo2Depth: 0.05, volume: 1 });
const bedVariants = (): { name: string; bed: Bed }[] => [{ name: 'A · Original', bed: bedA() }, { name: 'B · Deep', bed: { ...bedA(), f: 380, level: 0.26, lfo1Rate: 0.15, lfo1Depth: 0.14, lfo2Rate: 0.09 } }, { name: 'C · Choppy', bed: { ...bedA(), f: 1100, q: 0.9, level: 0.17, lfo1Rate: 0.4, lfo1Depth: 0.1, lfo2Rate: 0.21, lfo2Depth: 0.08 } }];

export const GAME: GameConfig = {
  gameId: 'pirate-broadside',
  title: 'Broadside sound designer',
  defaultSound: 'cannonBoom',
  sounds: ORIGINAL,
  configured: Object.fromEntries(Object.entries(CONFIGURED).map(([id, c]) => [id, { ...c, rev: 1 }])),
  inGame: [...IN_GAME],
  bed: { id: 'seaAmbience', ...BED, variants: bedVariants },
};
