// THE SOUND DESIGNER (generic): every game gets the same page. Only `game-config.ts` (next to this file, written per game) is game-specific. See SKILL.md.
// Built with esbuild; `@synth` is the game's own audio/synth.ts, so the page plays sounds through the very same synth the game uses.
import { R, clank, noise, tone } from '@synth';
import { L, N, T, M, baseMacro, clone, derive, type Bed, type Layer, type Macro, type Variant } from './layers';
import { GAME } from './game-config';
import { INSTRUMENTS, playNote, type InstrumentId } from '@themeModel';

// ---------------------------------------------------------------- what the game gave us
const ORIGINAL = GAME.sounds;
const CONFIGURED = GAME.configured ?? {};
const IN_GAME = new Set(GAME.inGame ?? []);
const BED_ID = GAME.bed?.id ?? '__no_bed__';
const BED = GAME.bed ?? { label: '', about: '' };
const bedVariants = (): { name: string; bed: Bed }[] => (GAME.bed ? GAME.bed.variants() : []);
void L; void M; void T;
document.title = GAME.title;
const titleEl = document.getElementById('title'); if (titleEl) titleEl.textContent = GAME.title;

function variantsOf(id: string): Variant[] {
  const o = ORIGINAL[id].layers;
  const heavy = baseMacro(); heavy.echoMix = 0.18; heavy.echoTime = 0.19; heavy.toneCut = 6000;
  const sharp = baseMacro(); sharp.volume = 0.95;
  const sparkle = (f: number, g: number, dur: number) => N('sharp top', 'highpass', f, g, dur, { q: 0.8, att: 0.001 });
  const tag = (v: Variant) => { v.layers.forEach((l, i) => (l.ref = i)); return v; };
  return [
    tag(CONFIGURED[id] ? { name: IN_GAME.has(id) ? 'A · Mine (in the game)' : 'A · Mine (not in the game yet)', macro: clone(CONFIGURED[id].macro), layers: clone(CONFIGURED[id].layers) } : { name: 'A · Original', macro: baseMacro(), layers: clone(o) }),
    tag({ name: 'B · Heavier', macro: heavy, layers: derive(o, 0.75, 1.25) }),
    tag({ name: 'C · Sharper', macro: sharp, layers: derive(o, 1.3, 0.78, [sparkle(5200, 0.18, 0.08)]) }),
  ];
}

// ---------------------------------------------------------------- state (kept in this browser)
const KEY = GAME.gameId + '-sound-designer-v1';
const state: Record<string, Variant[]> = {}; const bedState = bedVariants();
for (const id of Object.keys(ORIGINAL)) state[id] = variantsOf(id);
try { const saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved?.sounds) for (const id of Object.keys(saved.sounds)) if (state[id]) { state[id] = saved.sounds[id]; const fresh = variantsOf(id); state[id].forEach((v, vi) => { if (v.layers.length === fresh[vi].layers.length) v.layers.forEach((l, i) => { if (l.ref === undefined) l.ref = i; }); }); } if (GAME.bed && saved?.bed?.length) bedState.splice(0, saved.bed.length, ...saved.bed); } catch { /* fresh start */ }
let afterSave: () => void = () => {};
let appliedRev: Record<string, number> = {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ v: 5, sounds: state, bed: bedState, applied: appliedRev })); afterSave(); } catch { /* not saved */ } };
// Sounds the user has already finished (`configured` in game-config.ts): variant A becomes that design once per `rev`, even over an older save in this browser (the user's B and C edits and every other sound are left alone).
try {
  const applied: Record<string, number> = JSON.parse(localStorage.getItem(KEY) || '{}').applied ?? {}; let changed = false;
  for (const [id, c] of Object.entries(CONFIGURED)) if (state[id] && (c.rev ?? 1) > (applied[id] ?? 0)) { state[id][0] = variantsOf(id)[0]; applied[id] = c.rev ?? 1; changed = true; }
  appliedRev = applied; if (changed) save();
} catch { /* nothing saved yet */ }

// ---------------------------------------------------------------- audio
let ctx: AudioContext | null = null; let analyser: AnalyserNode | null = null; let bus: GainNode | null = null;
function audio() { if (!ctx) { ctx = new AudioContext(); analyser = ctx.createAnalyser(); analyser.fftSize = 1024; analyser.connect(ctx.destination); } if (ctx.state === 'suspended') void ctx.resume(); return ctx; }
function chain(c: AudioContext, m: Macro): { input: GainNode } {
  const input = c.createGain(); input.gain.value = m.volume;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = m.toneCut; lp.Q.value = 0.5;
  const dry = c.createGain(); input.connect(lp); lp.connect(dry); dry.connect(analyser!);
  if (m.echoMix > 0) { const d = c.createDelay(1.5); d.delayTime.value = m.echoTime; const fb = c.createGain(); fb.gain.value = m.echoFeedback; const wet = c.createGain(); wet.gain.value = m.echoMix; lp.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(analyser!); }
  return { input };
}
// SAVED SOUNDS: "Save sound" keeps the variant you are on as that sound's final version; the green check beside the sound shows it is saved and has not been changed since. "Copy all saved sounds" copies one JSON of every checked sound.
const SAVED_KEY = GAME.gameId + '-sound-designer-saved-v1';
let saved: Record<string, { vi: number; snap: string }> = {};
try { saved = JSON.parse(localStorage.getItem(SAVED_KEY) || '{}') || {}; } catch { /* none */ }
const persistSaved = () => { try { localStorage.setItem(SAVED_KEY, JSON.stringify(saved)); } catch { /* */ } };
const cleanLayers = (v: Variant) => v.layers.map((l) => { const { ref, mute, ...rest } = l; void ref; return mute ? { ...rest, mute: true } : rest; });
const snapOf = (id: string, vi: number): string => (id === BED_ID ? JSON.stringify({ bed: bedState[vi]?.bed }) : state[id]?.[vi] ? JSON.stringify({ macro: state[id][vi].macro, layers: cleanLayers(state[id][vi]) }) : '');
const isChecked = (id: string) => !!saved[id] && snapOf(id, saved[id].vi) === saved[id].snap;
const exportSaved = () => {
  const sounds: Record<string, unknown> = {};
  for (const id of ids.filter(isChecked)) { const vi = saved[id].vi; sounds[id] = id === BED_ID ? { variant: 'ABC'[vi], name: bedState[vi].name, bed: bedState[vi].bed } : { variant: 'ABC'[vi], name: state[id][vi].name, macro: state[id][vi].macro, layers: cleanLayers(state[id][vi]) }; }
  return { game: GAME.gameId, about: 'Final sounds saved on the ' + GAME.title + '. Each is a stack of layers (kind noise/tone/metal) plus whole-sound settings; a layer with "mute": true is left out.', sounds };
};
// The layer clipboard: Copy on a layer card, Paste at the bottom of any sound (it adds a copy of the layer there). Kept in this browser too.
const CLIP_KEY = GAME.gameId + '-sound-designer-clip-v1';
let clip: Layer | null = null;
try { clip = JSON.parse(localStorage.getItem(CLIP_KEY) || 'null'); } catch { /* none */ }
// Solo: at most one layer per sound variant (a radio button); while one is soloed only it plays (even if muted). Not saved, and not part of the JSON.
const solos = new Map<string, number>();
const soloKey = (id: string, vi: number) => id + ':' + vi;
function schedule(c: AudioContext, out: AudioNode, v: Variant, t0: number, only?: number) {
  const { pitch, stretch } = v.macro;
  for (const [li, l] of v.layers.entries()) {
    if (only !== undefined ? li !== only : l.mute) continue;
    const n = Math.max(1, Math.round(l.count)), step = (l.spread * stretch) / n;
    for (let i = 0; i < n; i++) {
      const jf = 1 + (Math.random() * 2 - 1) * l.jit, gain = l.g * (1 - Math.random() * l.gvar);
      const at = n === 1 ? l.delay * stretch : l.delay * stretch + (l.regular ? i * step * (1 - (l.accel * i) / n) : Math.random() * l.spread * stretch);
      const f = l.f * pitch * jf, f2 = l.f2 ? l.f2 * pitch * jf : 0, dur = Math.max(0.01, l.dur * stretch), att = Math.max(0.0005, l.att * stretch);
      if (l.kind === 'noise') noise(c, out, t0 + at, { type: l.type as BiquadFilterType, f, f2: f2 || undefined, q: l.q, g: gain, dur, att });
      else if (l.kind === 'tone' && l.instrument && l.instrument !== 'wave') playNote(c, out, t0 + at, l.instrument as InstrumentId, 69 + 12 * Math.log2(f / 440), dur, gain * 0.12, l.att >= 0.01 ? l.att : 0, 1);
      else if (l.kind === 'tone') tone(c, out, t0 + at, { type: l.type as OscillatorType, f, f2: f2 || undefined, dur, g: gain, att, vib: l.vibRate > 0 ? [l.vibRate, l.vibDepth] : undefined });
      else clank(c, out, t0 + at, f, gain, dur);
    }
  }
  void R;
}
function play(id: string, vi: number) {
  const c = audio(); const v = state[id][vi]; const { input } = chain(c, v.macro); bus = input; schedule(c, input, v, c.currentTime + 0.05, solos.get(soloKey(id, vi)));
}
let bedStop: (() => void) | null = null; let bedLive: { f: GainNode; filter: BiquadFilterNode; level: GainNode; l1: GainNode; l2: GainNode; o1: OscillatorNode; o2: OscillatorNode; vol: GainNode } | null = null;
function bedStart(b: Bed) {
  const c = audio(); if (bedStop) bedStop();
  const src = c.createBufferSource(); const buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; src.buffer = buf; src.loop = true;
  const filter = c.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = b.f; filter.Q.value = b.q;
  const level = c.createGain(); level.gain.value = b.level; const vol = c.createGain(); vol.gain.value = b.volume;
  const mk = (rate: number, depth: number) => { const o = c.createOscillator(); const g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(level.gain); o.start(); return { o, g }; };
  const a = mk(b.lfo1Rate, b.lfo1Depth), e = mk(b.lfo2Rate, b.lfo2Depth);
  src.connect(filter).connect(level).connect(vol).connect(analyser!); src.start();
  bedLive = { f: vol, filter, level, l1: a.g, l2: e.g, o1: a.o, o2: e.o, vol };
  bedStop = () => { try { src.stop(); a.o.stop(); e.o.stop(); } catch { /* */ } bedStop = null; bedLive = null; };
}

// ---------------------------------------------------------------- the page
const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
// Where you are is remembered: the sound, the A/B/C tab of EACH sound, each sound's scroll position and which "repeat" sections you opened. It survives switching sounds and reloading.
const UI_KEY = GAME.gameId + '-sound-designer-ui-v1';
interface Ui { current: string; tabs: Record<string, number>; scroll: Record<string, number>; open: Record<string, boolean> }
let ui: Ui = { current: GAME.defaultSound, tabs: {}, scroll: {}, open: {} };
try { const u = JSON.parse(localStorage.getItem(UI_KEY) || 'null'); if (u?.current) ui = { ...ui, ...u }; } catch { /* fresh */ }
const saveUi = () => { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch { /* not saved */ } };
let current = ui.current, vIndex = ui.tabs[ui.current] ?? 0;
const go = (id: string, vi: number, keepScroll: boolean) => { if (id !== current) ui.scroll[current] = scrollY; current = id; vIndex = vi; ui.current = id; ui.tabs[id] = vi; saveUi(); render(); scrollTo(0, ui.scroll[id] ?? 0); void keepScroll; };
const ids = [...Object.keys(ORIGINAL), ...(GAME.bed ? [BED_ID] : [])];

function slider(parent: HTMLElement, label: string, min: number, max: number, step: number, value: number, onInput: (v: number) => void, o: { log?: boolean; unit?: string } = {}) {
  const row = el('label', 'row'); row.append(el('span', 'lab', label));
  const input = el('input'); input.type = 'range';
  const toPos = (v: number) => (o.log ? Math.log(Math.max(v, min)) : v), fromPos = (p: number) => (o.log ? Math.exp(p) : p);
  input.min = String(toPos(min)); input.max = String(toPos(max)); input.step = o.log ? '0.001' : String(step); input.value = String(toPos(value));
  const out = el('span', 'val'); const show = (v: number) => { out.textContent = (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')) + (o.unit ?? ''); }; show(value);
  input.oninput = () => { let v = fromPos(+input.value); if (!o.log) v = +v; else v = +v.toPrecision(4); show(v); onInput(v); save(); };
  row.append(input, out); parent.append(row);
}
function select(parent: HTMLElement, label: string, options: string[], value: string, onChange: (v: string) => void) {
  const row = el('label', 'row'); row.append(el('span', 'lab', label)); const s = el('select');
  for (const o of options) { const op = el('option', '', o); op.value = o; s.append(op); } s.value = value; s.onchange = () => { onChange(s.value); save(); }; row.append(s); parent.append(row);
}

function renderList() {
  const list = $('list'); list.innerHTML = '';
  for (const id of ids) {
    const b = el('button', 'item' + (id === current ? ' on' : ''), id === BED_ID ? BED.label : ORIGINAL[id].label);
    if (isChecked(id)) { const ck = el('span', 'ck', '✓'); ck.title = 'saved (' + 'ABC'[saved[id].vi] + ') and not changed since'; b.append(ck); }
    b.onclick = () => go(id, ui.tabs[id] ?? 0, true); list.append(b);
  }
  const n = ids.filter(isChecked).length, box = $('copybox'); box.innerHTML = '';
  const all = el('button', 'copyall', `Copy all saved sounds (${n})`); all.disabled = n === 0;
  all.onclick = () => copyText(JSON.stringify(exportSaved(), null, 1), all);
  box.append(all, el('small', '', n === 0 ? 'Press "Save sound" on a sound to add it.' : 'Only sounds with a green ✓ are copied.'));
}
afterSave = () => { if (typeof ids !== 'undefined') renderList(); };
function render() {
  const keep = scrollY;
  renderAll();
  scrollTo(0, keep);
}
function renderAll() {
  renderList(); const main = $('main'); main.innerHTML = '';
  const isBed = current === BED_ID;
  const head = el('div', 'head'); head.append(el('h2', '', isBed ? BED.label : ORIGINAL[current].label), el('p', 'about', isBed ? BED.about : ORIGINAL[current].about)); main.append(head);
  const tabs = el('div', 'tabs'); const names = isBed ? bedState.map((v) => v.name) : state[current].map((v) => v.name);
  names.forEach((n, i) => { const b = el('button', 'tab' + (i === vIndex ? ' on' : ''), n); b.onclick = () => { ui.scroll[current] = scrollY; go(current, i, true); }; tabs.append(b); }); main.append(tabs);
  const bar = el('div', 'bar stick');
  if (isBed) {
    const start = el('button', 'go', bedStop ? 'Stop' : 'Start'); start.onclick = () => { if (bedStop) bedStop(); else bedStart(bedState[vIndex].bed); render(); }; bar.append(start);
  } else { const p = el('button', 'go', '▶ Play (space)'); p.onclick = () => play(current, vIndex); bar.append(p); }
  const reset = el('button', 'ghost', 'Reset this variant'); reset.onclick = () => { if (isBed) bedState[vIndex] = bedVariants()[vIndex]; else state[current][vIndex] = variantsOf(current)[vIndex]; save(); render(); }; bar.append(reset);
  const sv = el('button', 'savebtn' + (isChecked(current) && saved[current].vi === vIndex ? ' done' : ''), isChecked(current) && saved[current].vi === vIndex ? 'Saved ✓' : 'Save sound');
  sv.title = 'save this variant (' + 'ABC'[vIndex] + ') as the final version of this sound';
  sv.onclick = () => { saved[current] = { vi: vIndex, snap: snapOf(current, vIndex) }; persistSaved(); renderList(); render(); };
  bar.append(sv);
  if (saved[current]) { const un = el('button', 'ghost', 'Unsave'); un.onclick = () => { delete saved[current]; persistSaved(); renderList(); render(); }; bar.append(un); }
  main.append(bar);
  if (isBed) { renderBed(main); return; }
  const v = state[current][vIndex];
  const mac = el('section', 'card'); mac.append(el('h3', '', 'Whole sound'));
  slider(mac, 'volume', 0, 2, 0.01, v.macro.volume, (x) => (v.macro.volume = x));
  slider(mac, 'pitch', 0.4, 2.5, 0.01, v.macro.pitch, (x) => (v.macro.pitch = x), { unit: '×' });
  slider(mac, 'length', 0.3, 3, 0.01, v.macro.stretch, (x) => (v.macro.stretch = x), { unit: '×' });
  slider(mac, 'tone (low-pass)', 300, 20000, 1, v.macro.toneCut, (x) => (v.macro.toneCut = x), { log: true, unit: ' Hz' });
  slider(mac, 'echo amount', 0, 1, 0.01, v.macro.echoMix, (x) => (v.macro.echoMix = x));
  slider(mac, 'echo time', 0.04, 0.7, 0.01, v.macro.echoTime, (x) => (v.macro.echoTime = x), { unit: ' s' });
  slider(mac, 'echo repeats', 0, 0.85, 0.01, v.macro.echoFeedback, (x) => (v.macro.echoFeedback = x));
  main.append(mac);
  v.layers.forEach((l, i) => main.append(layerCard(v, l, i)));
  const add = el('div', 'bar');
  for (const [k, label] of [['noise', '+ noise layer (whoosh, crash, hiss)'], ['tone', '+ tone layer (thump, boom, sub)'], ['metal', '+ metal layer (clang, clank)']] as const) {
    const b = el('button', 'ghost', label); b.onclick = () => { v.layers.push(k === 'noise' ? N('new noise', 'bandpass', 1500, 0.3, 0.4) : k === 'tone' ? T('new tone', 'sine', 120, 50, 0.4, 0.5) : M('new metal', 2500, 0.6, 0.2)); save(); render(); }; add.append(b);
  }
  const paste = el('button', 'ghost', clip ? `Paste layer: ${clip.name || clip.kind} (${clip.kind})` : 'Paste layer (copy one first)');
  paste.disabled = !clip; paste.onclick = () => { if (!clip) return; const c = clone(clip); delete c.ref; delete c.mute; v.layers.push(c); save(); render(); scrollTo(0, document.body.scrollHeight); };
  add.append(paste);
  main.append(add);
}
function layerCard(v: Variant, l: Layer, i: number) {
  const card = el('section', 'card ' + l.kind); const h = el('div', 'lh');
  const name = el('input', 'name'); name.value = l.name || l.kind; name.oninput = () => { l.name = name.value; save(); };
  const kind = el('span', 'kind', l.kind === 'noise' ? 'NOISE' : l.kind === 'tone' ? 'TONE' : 'METAL');
  const del = el('button', 'x', 'remove'); del.onclick = () => { v.layers.splice(i, 1); solos.delete(soloKey(current, vIndex)); save(); render(); };
  const mute = el('button', 'm' + (l.mute ? ' on' : ''), l.mute ? 'Muted' : 'Mute'); mute.title = 'silence this layer without removing it'; mute.onclick = () => { l.mute = !l.mute; save(); render(); };
  const soloed = solos.get(soloKey(current, vIndex));
  const solo = el('button', 's' + (soloed === i ? ' on' : ''), soloed === i ? 'Solo ✓' : 'Solo'); solo.title = 'play only this layer (click again to hear the whole sound). Only one layer can be soloed at a time.';
  solo.onclick = () => { if (solos.get(soloKey(current, vIndex)) === i) solos.delete(soloKey(current, vIndex)); else solos.set(soloKey(current, vIndex), i); render(); };
  if (soloed !== undefined && soloed !== i) card.classList.add('notsolo');
  const cp = el('button', 'c', 'Copy'); cp.title = 'copy this layer, then use Paste at the bottom of any sound'; cp.onclick = () => { clip = clone(l); delete clip.ref; delete clip.mute; try { localStorage.setItem(CLIP_KEY, JSON.stringify(clip)); } catch { /* */ } cp.textContent = 'Copied ✓'; setTimeout(() => render(), 700); };
  const rst = el('button', 'r', 'Reset'); rst.title = 'put just this layer back to how it started';
  const start = l.ref !== undefined ? variantsOf(current)[vIndex].layers[l.ref] : undefined; if (!start) { rst.disabled = true; rst.title = 'a layer you added has no starting point (remove it instead)'; }
  rst.onclick = () => { if (start) { const keepMute = l.mute; Object.assign(l, clone(start), { ref: l.ref, mute: keepMute }); save(); render(); } };
  if (l.mute) card.classList.add('muted');
  h.append(kind, name, solo, mute, cp, rst, del); card.append(h);
  if (l.kind === 'noise') select(card, 'filter', ['lowpass', 'highpass', 'bandpass', 'notch'], l.type, (x) => (l.type = x));
  const onInstrument = l.kind === 'tone' && !!l.instrument && l.instrument !== 'wave';
  if (l.kind === 'tone') select(card, 'instrument', ['wave', ...INSTRUMENTS.map((x) => x.id)], l.instrument ?? 'wave', (x) => { l.instrument = x === 'wave' ? undefined : x; render(); });
  if (l.kind === 'tone' && !onInstrument) select(card, 'wave', ['sine', 'triangle', 'square', 'sawtooth'], l.type, (x) => (l.type = x));
  slider(card, l.kind === 'metal' ? 'pitch' : l.kind === 'noise' ? 'filter start' : 'pitch start', 20, 12000, 1, l.f, (x) => (l.f = x), { log: true, unit: ' Hz' });
  if (l.kind !== 'metal' && !onInstrument) slider(card, l.kind === 'noise' ? 'filter end (0 = none)' : 'pitch end (0 = none)', 0, 12000, 1, l.f2, (x) => (l.f2 = x < 21 ? 0 : x), { unit: ' Hz' });
  if (l.kind === 'noise') slider(card, 'resonance (Q)', 0.1, 30, 0.1, l.q, (x) => (l.q = x));
  slider(card, 'level', 0, 1.5, 0.01, l.g, (x) => (l.g = x));
  slider(card, 'length', 0.01, 3, 0.01, l.dur, (x) => (l.dur = x), { unit: ' s' });
  if (l.kind !== 'metal') slider(card, onInstrument ? 'attack (under 0.01 = the instrument\'s own)' : 'attack (fade in)', 0.0005, 2, 0.001, l.att, (x) => (l.att = x), { log: true, unit: ' s' });
  slider(card, 'starts after', 0, 2.5, 0.005, l.delay, (x) => (l.delay = x), { unit: ' s' });
  if (l.kind === 'tone' && !onInstrument) { slider(card, 'wobble speed', 0, 20, 0.1, l.vibRate, (x) => (l.vibRate = x), { unit: ' Hz' }); slider(card, 'wobble depth', 0, 40, 0.5, l.vibDepth, (x) => (l.vibDepth = x), { unit: ' Hz' }); }
  const okey = current + ':' + vIndex + ':' + i; const many = el('details', 'many'); many.open = ui.open[okey] ?? l.count > 1; many.ontoggle = () => { ui.open[okey] = many.open; saveUi(); }; many.append(el('summary', '', 'repeat this layer many times (crackles, debris, ratchets)'));
  slider(many, 'how many', 1, 40, 1, l.count, (x) => (l.count = x));
  slider(many, 'spread over', 0.02, 2.5, 0.01, l.spread, (x) => (l.spread = x), { unit: ' s' });
  const reg = el('label', 'row'); reg.append(el('span', 'lab', 'evenly spaced (else random)')); const cb = el('input'); cb.type = 'checkbox'; cb.checked = l.regular; cb.onchange = () => { l.regular = cb.checked; save(); }; reg.append(cb); many.append(reg);
  slider(many, 'speeds up', 0, 0.9, 0.01, l.accel, (x) => (l.accel = x));
  slider(many, 'pitch variation', 0, 0.9, 0.01, l.jit, (x) => (l.jit = x));
  slider(many, 'loudness variation', 0, 1, 0.01, l.gvar, (x) => (l.gvar = x));
  card.append(many); return card;
}
function renderBed(main: HTMLElement) {
  const b = bedState[vIndex].bed; const card = el('section', 'card'); card.append(el('h3', '', 'Sea (changes apply as you drag; Start again to hear a fresh loop)'));
  const live = (fn: () => void) => (x: number) => { void x; fn(); if (bedLive) { bedLive.filter.frequency.value = b.f; bedLive.filter.Q.value = b.q; bedLive.level.gain.value = b.level; bedLive.vol.gain.value = b.volume; bedLive.l1.gain.value = b.lfo1Depth; bedLive.l2.gain.value = b.lfo2Depth; bedLive.o1.frequency.value = b.lfo1Rate; bedLive.o2.frequency.value = b.lfo2Rate; } };
  slider(card, 'volume', 0, 2, 0.01, b.volume, (x) => live(() => (b.volume = x))(x));
  slider(card, 'muffle (low-pass)', 150, 4000, 1, b.f, (x) => live(() => (b.f = x))(x), { log: true, unit: ' Hz' });
  slider(card, 'resonance (Q)', 0.1, 6, 0.1, b.q, (x) => live(() => (b.q = x))(x));
  slider(card, 'base loudness', 0, 0.6, 0.005, b.level, (x) => live(() => (b.level = x))(x));
  slider(card, 'big swell speed', 0.03, 1, 0.01, b.lfo1Rate, (x) => live(() => (b.lfo1Rate = x))(x), { unit: ' Hz' });
  slider(card, 'big swell depth', 0, 0.3, 0.005, b.lfo1Depth, (x) => live(() => (b.lfo1Depth = x))(x));
  slider(card, 'slow swell speed', 0.02, 0.6, 0.01, b.lfo2Rate, (x) => live(() => (b.lfo2Rate = x))(x), { unit: ' Hz' });
  slider(card, 'slow swell depth', 0, 0.3, 0.005, b.lfo2Depth, (x) => live(() => (b.lfo2Depth = x))(x));
  main.append(card);
}
function copyText(text: string, btn: HTMLElement) { const done = () => { const o = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(() => (btn.textContent = o), 1200); }; if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => fallback(text, done)); else fallback(text, done); }
function fallback(text: string, done: () => void) { const t = el('textarea'); t.value = text; document.body.append(t); t.select(); try { document.execCommand('copy'); done(); } catch { /* */ } t.remove(); }

// Space plays the sound wherever the focus is (a slider, a button, a checkbox...) and never scrolls the page or presses the focused button; only typing in a name box keeps its spaces.
const typing = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && (t.type === 'text' || t.type === ''));
addEventListener('keydown', (e) => { if (e.code !== 'Space' || typing(e.target)) return; e.preventDefault(); if (!e.repeat && current !== BED_ID) play(current, vIndex); });
addEventListener('keyup', (e) => { if (e.code === 'Space' && !typing(e.target)) e.preventDefault(); });
const scope = $<HTMLCanvasElement>('scope'); const g = scope.getContext('2d')!;
function draw() { requestAnimationFrame(draw); const w = (scope.width = scope.clientWidth), h = (scope.height = 70); g.fillStyle = '#0e1114'; g.fillRect(0, 0, w, h); if (!analyser) return; const data = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(data); g.strokeStyle = '#6fd3ff'; g.beginPath(); for (let i = 0; i < data.length; i++) { const x = (i / data.length) * w, y = (data[i] / 255) * h; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
draw(); render(); scrollTo(0, ui.scroll[current] ?? 0); void bus;
let scrollTimer = 0;
addEventListener('scroll', () => { clearTimeout(scrollTimer); scrollTimer = window.setTimeout(() => { ui.scroll[current] = scrollY; saveUi(); }, 200); });
