import { isMuted } from './soundSettings';
import type { SoundFn } from './snowSounds';
import { duckMusic, startMusic } from './music';
import { levelOf } from './mix';

/**
 * A "bed": a sound that keeps going until it is stopped (a game's own theme music, a sea ambience). It gets the node to play into (already
 * at the right volume and following the mute setting) and returns the function that stops whatever it scheduled.
 */
export type BedFn = (ctx: BaseAudioContext, out: AudioNode) => () => void;

/**
 * "Spatial" sound: every sound has a place in the world, and you hear it as if you stood at the listener's place.
 * Close sounds are loud, far ones fade out (linearly, to silence at maxDistance), and a sound to your left or right
 * comes out of the matching ear. World units match the game's (x = east, z = south; the camera looks north, so east
 * is on the right of the screen). Distance and pan are worked out here, rather than with the browser's 3D PannerNode,
 * because that one throws anything a couple of units to the side entirely into one ear.
 */
export const HEARING = {
  refDistance: 4, // closer than this: full volume
  maxDistance: 40, // farther than this: silent (and not even created)
};

export interface Mixer {
  /** Where the listener is standing (the player you follow). */
  setListener(x: number, z: number): void;
  /** Play `sound` at a world position. `gain` is its overall loudness (1 = full). Silently skipped when out of earshot. */
  play(sound: SoundFn, x: number, z: number, gain: number, strength?: number, at?: number): void;
  /** Play `sound` already worked out for the listener: its loudness (`gain`) and which ear it is in (`pan`, -1 left .. 1 right). For a game with its own idea of distance (Broadside Battle's ships and whale). */
  playPanned(sound: SoundFn, gain: number, pan: number, strength?: number, at?: number): void;
  /** Play `sound` with no place in the world: the same volume and balance for everyone (the clock, the drumroll, the fanfare). */
  playFlat(sound: SoundFn, gain: number, strength?: number, at?: number): void;
}

/** Builds a mixer on any audio context (a real one in the game, an offline one in tests). */
export function createMixer(ctx: BaseAudioContext): Mixer {
  // A compressor on the way out stops a pile-up of loud collisions from distorting.
  const master = ctx.createGain();
  master.gain.value = 0.8;
  const compressor = ctx.createDynamicsCompressor();
  master.connect(compressor).connect(ctx.destination);

  const listener = { x: 0, z: 0 };

  return {
    setListener(x, z) {
      listener.x = x;
      listener.z = z;
    },

    play(sound, x, z, gain, strength = 1, at = ctx.currentTime) {
      const dx = x - listener.x;
      const distance = Math.hypot(dx, z - listener.z);
      if (distance >= HEARING.maxDistance) return; // out of earshot: don't even build it
      // Loudness: full up close, fading in a straight line to silence at maxDistance.
      const near = Math.min(1, Math.max(0, 1 - (distance - HEARING.refDistance) / (HEARING.maxDistance - HEARING.refDistance)));
      // Left/right: east of the listener = right ear. Gentle on purpose (never fully one-sided) so close balls don't sound lopsided.
      const pan = Math.max(-0.8, Math.min(0.8, dx / 20));
      const level = ctx.createGain();
      level.gain.value = gain * near;
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      level.connect(panner).connect(master);
      sound(ctx, level, at, strength);
    },

    playPanned(sound, gain, pan, strength = 1, at = ctx.currentTime) {
      if (gain < 0.003) return; // inaudible: don't build it
      const level = ctx.createGain();
      level.gain.value = gain;
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      level.connect(panner).connect(master);
      sound(ctx, level, at, strength);
    },

    playFlat(sound, gain, strength = 1, at = ctx.currentTime) {
      const level = ctx.createGain();
      level.gain.value = gain;
      level.connect(master);
      sound(ctx, level, at, strength);
    },
  };
}

// ---------- the real thing, shared by the whole app ----------

let ctx: AudioContext | null = null;
let mixer: Mixer | null = null;

/**
 * Browsers keep audio silent until the person has touched the page. We create and "resume" the audio context on
 * the first tap/click/key, which is long before a round starts (they tap Ready), so sound just works.
 */
function unlock() {
  try {
    if (!ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new Ctx();
      mixer = createMixer(ctx);
      startMusic(ctx); // background music loops from the first tap on
    }
    if (ctx.state !== 'running') void ctx.resume();
  } catch {
    /* no audio available: the game just stays silent */
  }
}
if (typeof window !== 'undefined') {
  for (const event of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(event, unlock, { passive: true });
}

/** The game's sound output. Every call is a safe no-op while muted, before the first tap, or if audio isn't supported. */
export const audio = {
  unlock,
  setListener(x: number, z: number) {
    mixer?.setListener(x, z);
  },
  play(sound: SoundFn, x: number, z: number, gain: number, strength = 1) {
    if (!mixer || !ctx || ctx.state !== 'running' || isMuted()) return;
    mixer.play(sound, x, z, gain * levelOf(sound), strength); // (`levelOf`: the mixer table, mix.ts)
  },
  /** A sound whose loudness and ear were already worked out by the game (see `Mixer.playPanned`). `delaySeconds` schedules it ahead on the audio clock. */
  playPanned(sound: SoundFn, gain: number, pan: number, delaySeconds = 0, strength = 1) {
    if (!mixer || !ctx || ctx.state !== 'running' || isMuted()) return;
    mixer.playPanned(sound, gain * levelOf(sound), pan, strength, ctx.currentTime + delaySeconds);
  },
  /** A sound that belongs to everyone equally (no place, no fading): used for the winner sequence. `delaySeconds` schedules it ahead on the audio clock. */
  playFlat(sound: SoundFn, gain: number, delaySeconds = 0, strength = 1) {
    if (!mixer || !ctx || ctx.state !== 'running' || isMuted()) return;
    mixer.playFlat(sound, gain * levelOf(sound), strength, ctx.currentTime + delaySeconds);
  },
  /**
   * Starts a bed (see `BedFn`) at the given loudness and returns the function that fades it out and stops it. While it plays, the app's
   * own background music is silenced (so the two never fight). It follows the mute setting, and is a safe no-op before the first tap.
   */
  startBed(make: BedFn, gain: number): () => void {
    const live = ctx;
    const mix = mixer;
    if (!live || !mix || live.state !== 'running') return () => {};
    const release = duckMusic();
    const held: { level: GainNode | null; stop: () => void } = { level: null, stop: () => {} };
    mix.playFlat((c, out) => { held.level = out as GainNode; held.stop = make(c, out); }, 0); // (the mixer hands us a gain node: we steer it ourselves)
    const loudness = gain * levelOf(make);
    const follow = () => held.level?.gain.setTargetAtTime(isMuted() ? 0 : loudness, live.currentTime, 0.4); // (a slow fade in, and a fade out when muted)
    follow();
    const timer = setInterval(follow, 200);
    return () => {
      clearInterval(timer);
      held.stop();
      held.level?.gain.setTargetAtTime(0, live.currentTime, 0.15);
      release();
      setTimeout(() => held.level?.disconnect(), 1500);
    };
  },
};
