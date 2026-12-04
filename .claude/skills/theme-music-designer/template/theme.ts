// THE THEME MUSIC DESIGNER (generic: every game gets this same page; only game-theme-config.ts is game-specific; see SKILL.md). Tune a game's theme music (tempo, chords per bar, a melody on a piano roll, chords, bass and drums, each with an instrument you pick). Only `game-theme-config.ts` is game-specific.
import { GAME_THEME } from './game-theme-config';
import { BASS_PATTERNS, CHORD_PATTERNS, DRUMS, INSTRUMENTS, QUALITIES, SPECIALS, chordTones, noteName, playNote, scheduleBar, type Theme, type Track, type InstrumentId } from '@themeModel';

const clone = <X,>(x: X): X => JSON.parse(JSON.stringify(x));
const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

// ---------------------------------------------------------------- state (kept in this browser)
const G = GAME_THEME;
const KEY = G.gameId + '-theme-designer-v1';
function variants(): { name: string; theme: Theme }[] {
  const a = G.original(); const b = G.original(); b.tempo = Math.round(a.tempo * 0.86); b.master.toneCut = 6000; const c = G.original(); c.tempo = Math.round(a.tempo * 1.14);
  return [{ name: 'A · Original', theme: a }, { name: 'B · Slower, darker', theme: b }, { name: 'C · Faster', theme: c }];
}
let state = variants();
let saved: { vi: number; snap: string } | null = null;
let vi = 0; let scrollSave: Record<string, number> = {};
try { const raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw?.state?.length === 3) { state = raw.state; saved = raw.saved ?? null; vi = raw.vi ?? 0; scrollSave = raw.scroll ?? {}; } } catch { /* fresh */ }
const cur = () => state[vi].theme;
const snap = () => JSON.stringify(cur());
const isSaved = () => !!saved && saved.vi === vi && saved.snap === snap();
const anySaved = () => !!saved && JSON.stringify(state[saved.vi].theme) === saved.snap;
function save() { try { localStorage.setItem(KEY, JSON.stringify({ state, saved, vi, scroll: scrollSave })); } catch { /* not saved */ } refreshSavedMarks(); }

// ---------------------------------------------------------------- audio
let ctx: AudioContext | null = null; let analyser: AnalyserNode | null = null; let master: GainNode | null = null; let lp: BiquadFilterNode | null = null;
let echoWet: GainNode | null = null; let echoDelay: DelayNode | null = null; let echoFb: GainNode | null = null;
function audio() {
  if (!ctx) {
    ctx = new AudioContext(); analyser = ctx.createAnalyser(); analyser.fftSize = 1024; analyser.connect(ctx.destination);
    master = ctx.createGain(); lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; master.connect(lp); lp.connect(analyser);
    echoDelay = ctx.createDelay(1.5); echoFb = ctx.createGain(); echoWet = ctx.createGain(); lp.connect(echoDelay); echoDelay.connect(echoFb); echoFb.connect(echoDelay); echoDelay.connect(echoWet); echoWet.connect(analyser);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  applyMaster(); return ctx;
}
function applyMaster() { if (!ctx || !master || !lp || !echoWet || !echoDelay || !echoFb) return; const m = cur().master; master.gain.value = m.volume; lp.frequency.value = m.toneCut; echoWet.gain.value = m.echoMix; echoDelay.delayTime.value = m.echoTime; echoFb.gain.value = m.echoFeedback; }
let playing = false; let timer = 0; let nextBarAt = 0; let barCounter = 0; let startedAt = 0; let loopStart = 0; let soloId: string | undefined;
function play() {
  const c = audio(); stop(); playing = true;
  nextBarAt = c.currentTime + 0.1; startedAt = nextBarAt; barCounter = 0;
  const tick = () => { while (nextBarAt < c.currentTime + 1.2) { const th = cur(); scheduleBar(c, master!, th, barCounter % th.bars.length, nextBarAt, soloId); nextBarAt += (60 / th.tempo) * 4; barCounter++; } };
  tick(); timer = window.setInterval(tick, 100);
  loopStart = startedAt; renderTransport();
}
function stop() { clearInterval(timer); playing = false; renderTransport(); }
// the bar being heard now (for the playhead): barCounter counts scheduled bars, so work it out from the clock
function playhead(): { bar: number; beat: number } | null {
  if (!playing || !ctx) return null; const th = cur(); const barLen = (60 / th.tempo) * 4; const t = ctx.currentTime - loopStart; if (t < 0) return null;
  // (tempo changes shift later bars only; this is close enough for a playhead)
  const idx = Math.floor(t / barLen); return { bar: idx % th.bars.length, beat: ((t % barLen) / barLen) * 4 };
}

// ---------------------------------------------------------------- the page
let soloIdUi: string | undefined;
function renderTransport() { const b = $('play'); if (b) b.textContent = playing ? '■ Stop' : '▶ Play the theme'; }
function refreshSavedMarks() {
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach((t) => { const i = +t.dataset.tab!; const ok = !!saved && saved.vi === i && saved.snap === JSON.stringify(state[i].theme); t.classList.toggle('saved', ok); });
  const sv = $('savebtn'); if (sv) { sv.textContent = isSaved() ? 'Saved ✓' : 'Save theme'; sv.classList.toggle('done', isSaved()); }
  const cp = $('copysaved') as HTMLButtonElement | null; if (cp) { cp.disabled = !anySaved(); cp.textContent = anySaved() ? `Copy saved theme (${'ABC'[saved!.vi]})` : 'Copy saved theme'; }
}
function slider(parent: HTMLElement, label: string, min: number, max: number, step: number, value: number, onInput: (v: number) => void, unit = '', log = false) {
  const row = el('label', 'row'); row.append(el('span', 'lab', label));
  const input = el('input'); input.type = 'range';
  const to = (v: number) => (log ? Math.log(Math.max(v, min)) : v), from = (p: number) => (log ? Math.exp(p) : p);
  input.min = String(to(min)); input.max = String(to(max)); input.step = log ? '0.001' : String(step); input.value = String(to(value));
  const out = el('span', 'val'); const show = (v: number) => { out.textContent = (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : (+v.toFixed(3)).toString()) + unit; }; show(value);
  input.oninput = () => { let v = from(+input.value); if (log) v = +v.toPrecision(4); show(v); onInput(v); applyMaster(); save(); };
  row.append(input, out); parent.append(row);
}
function select<T extends string>(parent: HTMLElement, label: string, options: { id: T; label: string }[], value: T, onChange: (v: T) => void) {
  const row = el('label', 'row'); row.append(el('span', 'lab', label)); const s = el('select');
  for (const o of options) { const op = el('option', '', o.label); op.value = o.id; s.append(op); } s.value = value; s.onchange = () => { onChange(s.value as T); save(); render(true); }; row.append(s); parent.append(row);
}
function render(keepScroll = false) {
  const y = scrollY; const root = $('main'); root.innerHTML = '';
  const th = cur();
  // header + tabs
  const head = el('div', 'head'); head.append(el('h2', '', G.themeName), el('p', 'about', 'Tune the theme: tempo, the chords of each bar, a melody you draw, and the instruments. Press Play; edits are heard from the next bar.')); root.append(head);
  const tabs = el('div', 'tabs'); state.forEach((v, i) => { const b = el('button', 'tab' + (i === vi ? ' on' : ''), v.name); b.dataset.tab = String(i); b.onclick = () => { stop(); vi = i; save(); render(); }; tabs.append(b); }); root.append(tabs);
  const bar = el('div', 'bar stick');
  const p = el('button', 'go', ''); p.id = 'play'; p.onclick = () => (playing ? stop() : play()); bar.append(p);
  const sv = el('button', 'savebtn', 'Save theme'); sv.id = 'savebtn'; sv.onclick = () => { saved = { vi, snap: snap() }; save(); }; bar.append(sv);
  const cp = el('button', 'ghost', 'Copy saved theme'); cp.id = 'copysaved'; cp.onclick = () => copyText(JSON.stringify(exportSaved(), null, 1), cp); bar.append(cp);
  const rs = el('button', 'ghost', 'Reset this variant'); rs.onclick = () => { stop(); state[vi] = variants()[vi]; save(); render(); }; bar.append(rs);
  root.append(bar);
  // whole song
  const song = el('section', 'card'); song.append(el('h3', '', 'Whole theme'));
  slider(song, 'tempo', 60, 220, 1, th.tempo, (v) => (th.tempo = v), ' bpm');
  slider(song, 'volume', 0, 2, 0.01, th.master.volume, (v) => (th.master.volume = v));
  slider(song, 'tone (low-pass)', 300, 20000, 1, th.master.toneCut, (v) => (th.master.toneCut = v), ' Hz', true);
  slider(song, 'echo amount', 0, 1, 0.01, th.master.echoMix, (v) => (th.master.echoMix = v));
  slider(song, 'echo time', 0.04, 0.7, 0.01, th.master.echoTime, (v) => (th.master.echoTime = v), ' s');
  slider(song, 'echo repeats', 0, 0.85, 0.01, th.master.echoFeedback, (v) => (th.master.echoFeedback = v));
  root.append(song);
  root.append(barsCard(th));
  th.tracks.forEach((t, i) => root.append(trackCard(th, t, i)));
  const add = el('div', 'bar');
  for (const [k, label] of [['melody', '+ melody'], ['chords', '+ chords'], ['bass', '+ bass'], ['drums', '+ drums']] as const) { const b = el('button', 'ghost', label); b.onclick = () => { th.tracks.push(newTrack(k)); save(); render(true); }; add.append(b); }
  root.append(add);
  renderTransport(); refreshSavedMarks();
  scrollTo(0, keepScroll ? y : scrollSave[String(vi)] ?? 0);
}
function newTrack(kind: Track['kind']): Track {
  const id = kind + Math.random().toString(36).slice(2, 6); const base = { id, volume: 1, mute: false, octave: 0, attack: 0, bright: 1 };
  if (kind === 'melody') return { ...base, kind, name: 'New melody', instrument: 'whistle', doubleLevel: 0, notes: [] };
  if (kind === 'chords') return { ...base, kind, name: 'New chords', instrument: 'pluck', pattern: 'backbeat', voicing: 'triad', length: 0.9 };
  if (kind === 'bass') return { ...base, kind, name: 'New bass', instrument: 'bass', octave: -1, pattern: 'rootFifth', length: 0.9 };
  const grid = Object.fromEntries(DRUMS.map((d) => [d.id, new Array(16).fill(0)])) as never;
  return { ...base, kind: 'drums', name: 'New drums', instrument: 'brass', grid };
}

// ---- the bars table
function barsCard(th: Theme) {
  const card = el('section', 'card'); card.append(el('h3', '', 'Bars: the chord of each bar (four beats), and a special moment'));
  const wrap = el('div', 'bars');
  th.bars.forEach((b, i) => {
    const col = el('div', 'barcol'); col.dataset.bar = String(i); col.append(el('div', 'barno', 'bar ' + (i + 1)));
    const root = el('select'); for (let m = 28; m <= 64; m++) { const o = el('option', '', noteName(m)); o.value = String(m); root.append(o); } root.value = String(b.root); root.onchange = () => { b.root = +root.value; save(); redrawRolls(); };
    const q = el('select'); for (const x of QUALITIES) { const o = el('option', '', x); o.value = x; q.append(o); } q.value = b.quality; q.onchange = () => { b.quality = q.value as never; save(); redrawRolls(); };
    const sp = el('select'); for (const x of SPECIALS) { const o = el('option', '', x.label); o.value = x.id; sp.append(o); } sp.value = b.special; sp.onchange = () => { b.special = sp.value as never; save(); };
    col.append(root, q, sp); wrap.append(col);
  });
  card.append(wrap);
  const ctl = el('div', 'bar');
  const add = el('button', 'ghost', '+ add a bar'); add.onclick = () => { const l = th.bars[th.bars.length - 1]; th.bars.push({ ...l, special: 'none' }); save(); render(true); };
  const del = el('button', 'ghost', '– remove last bar'); del.disabled = th.bars.length <= 1; del.onclick = () => { th.bars.pop(); for (const t of th.tracks) if (t.kind === 'melody') t.notes = t.notes.filter((n) => n.beat < th.bars.length * 4); save(); render(true); };
  ctl.append(add, del); card.append(ctl); return card;
}

// ---- a track card
function trackCard(th: Theme, t: Track, i: number) {
  const card = el('section', 'card ' + t.kind + (t.mute ? ' muted' : '') + (soloIdUi && soloIdUi !== t.id ? ' notsolo' : ''));
  const h = el('div', 'lh'); const kind = el('span', 'kind', t.kind.toUpperCase()); const name = el('input', 'name'); name.value = t.name; name.oninput = () => { t.name = name.value; save(); };
  const solo = el('button', 's' + (soloIdUi === t.id ? ' on' : ''), soloIdUi === t.id ? 'Solo ✓' : 'Solo'); solo.onclick = () => { soloIdUi = soloIdUi === t.id ? undefined : t.id; soloId = soloIdUi; render(true); if (playing) play(); };
  const mute = el('button', 'm' + (t.mute ? ' on' : ''), t.mute ? 'Muted' : 'Mute'); mute.onclick = () => { t.mute = !t.mute; save(); render(true); };
  const del = el('button', 'x', 'remove'); del.onclick = () => { th.tracks.splice(i, 1); if (soloIdUi === t.id) { soloIdUi = undefined; soloId = undefined; } save(); render(true); };
  h.append(kind, name, solo, mute, del); card.append(h);
  if (t.kind !== 'drums') {
    select<InstrumentId>(card, 'instrument', INSTRUMENTS.map((x) => ({ id: x.id, label: x.label + ' — ' + x.about })), t.instrument, (v) => { t.instrument = v; });
    const test = el('button', 'ghost small', 'hear this instrument'); test.onclick = () => { const c = audio(); const note = t.kind === 'bass' ? 40 : 69; playNote(c, master!, c.currentTime + 0.05, t.instrument, note + t.octave * 12, 0.9, t.kind === 'bass' ? 0.12 * t.volume : 0.075 * t.volume, t.attack, t.bright); }; card.append(test);
  }
  slider(card, 'volume', 0, 2, 0.01, t.volume, (v) => (t.volume = v));
  if (t.kind !== 'drums') {
    slider(card, 'octave', -3, 3, 1, t.octave, (v) => { t.octave = Math.round(v); });
    slider(card, 'attack (0 = the instrument\'s own)', 0, 0.8, 0.005, t.attack, (v) => (t.attack = v), ' s');
    slider(card, 'brightness (1 = the instrument\'s own)', 0.3, 3, 0.01, t.bright, (v) => (t.bright = v), '×');
  }
  if (t.kind === 'chords') {
    select(card, 'pattern', CHORD_PATTERNS, t.pattern, (v) => { t.pattern = v; });
    select(card, 'chord shape', [{ id: 'triad', label: 'full chord (root, third, fifth)' }, { id: 'root', label: 'root note only' }, { id: 'power', label: 'power chord (root, fifth, octave)' }] as { id: 'triad' | 'root' | 'power'; label: string }[], t.voicing, (v) => { t.voicing = v; });
    slider(card, t.pattern === 'sustain' ? 'hold for (beats)' : 'note length (share of the step)', 0.1, t.pattern === 'sustain' ? 4 : 1.5, 0.05, t.length, (v) => (t.length = v));
  }
  if (t.kind === 'bass') {
    select(card, 'pattern', BASS_PATTERNS, t.pattern, (v) => { t.pattern = v; });
    slider(card, 'note length (share)', 0.1, 1.5, 0.05, t.length, (v) => (t.length = v));
  }
  if (t.kind === 'melody') {
    slider(card, 'doubled an octave lower (0 = off)', 0, 1, 0.01, t.doubleLevel, (v) => (t.doubleLevel = v));
    card.append(rollEditor(th, t));
  }
  if (t.kind === 'drums') card.append(drumGrid(t));
  return card;
}

// ---- the piano roll (draw the melody)
const rolls: { draw: () => void }[] = [];
const redrawRolls = () => rolls.forEach((r) => r.draw());
let rollLen = 1; let rollLo = 57; const ROWS = 37; const BEAT_W = 22; const ROW_H = 11; const LABEL_W = 34;
function rollEditor(th: Theme, t: Extract<Track, { kind: 'melody' }>) {
  const wrap = el('div', 'roll');
  const ctl = el('div', 'bar');
  ctl.append(el('span', 'lab', 'draw notes this long:'));
  for (const L of [0.25, 0.5, 1, 2, 4]) { const b = el('button', 'len' + (rollLen === L ? ' on' : ''), String(L) + ' beat' + (L === 1 ? '' : 's')); b.onclick = () => { rollLen = L; ctl.querySelectorAll('.len').forEach((x) => x.classList.remove('on')); b.classList.add('on'); }; ctl.append(b); }
  for (const [label, d] of [['▲ octave', 12], ['▼ octave', -12]] as const) { const b = el('button', 'ghost small', 'shift tune ' + label); b.onclick = () => { for (const n of t.notes) n.note += d; save(); draw(); }; ctl.append(b); }
  const clear = el('button', 'ghost small', 'clear'); clear.onclick = () => { t.notes = []; save(); draw(); }; ctl.append(clear);
  const up = el('button', 'ghost small', 'view ▲'); up.onclick = () => { rollLo += 6; draw(); }; const dn = el('button', 'ghost small', 'view ▼'); dn.onclick = () => { rollLo -= 6; draw(); }; ctl.append(up, dn);
  wrap.append(ctl);
  const scroller = el('div', 'rollscroll'); const cv = el('canvas'); scroller.append(cv); wrap.append(scroller);
  wrap.append(el('p', 'hint', 'Click an empty square to add a note, click a note to remove it. The faint bands are the notes of that bar\'s chord. The yellow line is where the music is now.'));
  const draw = () => {
    const beats = th.bars.length * 4; const w = LABEL_W + beats * BEAT_W, h = ROWS * ROW_H; const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const g = cv.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0e1114'; g.fillRect(0, 0, w, h); g.font = '9px system-ui';
    for (let r = 0; r < ROWS; r++) {
      const m = rollLo + ROWS - 1 - r, y = r * ROW_H; const black = [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
      g.fillStyle = black ? '#12161b' : '#161b21'; g.fillRect(LABEL_W, y, w - LABEL_W, ROW_H);
      g.fillStyle = '#6c7885'; if (m % 12 === 0 || m % 12 === 9 || m % 12 === 4) g.fillText(noteName(m), 2, y + 9);
    }
    th.bars.forEach((b, bi) => { const tones = chordTones(b.root, b.quality).map((x) => ((x % 12) + 12) % 12); for (let r = 0; r < ROWS; r++) { const m = rollLo + ROWS - 1 - r; if (tones.includes(((m % 12) + 12) % 12)) { g.fillStyle = 'rgba(77,163,255,.14)'; g.fillRect(LABEL_W + bi * 4 * BEAT_W, r * ROW_H, 4 * BEAT_W, ROW_H); } } });
    for (let b = 0; b <= beats; b++) { g.strokeStyle = b % 4 === 0 ? '#4a5663' : '#232a32'; g.beginPath(); g.moveTo(LABEL_W + b * BEAT_W + 0.5, 0); g.lineTo(LABEL_W + b * BEAT_W + 0.5, h); g.stroke(); }
    for (const n of t.notes) { const r = rollLo + ROWS - 1 - n.note; if (r < 0 || r >= ROWS) continue; g.fillStyle = '#ffb86b'; g.fillRect(LABEL_W + n.beat * BEAT_W + 1, r * ROW_H + 1, Math.max(3, n.len * BEAT_W - 2), ROW_H - 2); }
    const ph = playhead(); if (ph) { g.strokeStyle = '#ffe14d'; g.lineWidth = 2; const x = LABEL_W + (ph.bar * 4 + ph.beat) * BEAT_W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.lineWidth = 1; }
  };
  cv.onclick = (e) => {
    const rect = cv.getBoundingClientRect(); const x = e.clientX - rect.left - LABEL_W, y = e.clientY - rect.top; if (x < 0) return;
    const row = Math.floor(y / ROW_H), note = rollLo + ROWS - 1 - row, beat = Math.floor(x / BEAT_W / 0.25) * 0.25;
    const hit = t.notes.findIndex((n) => n.note === note && beat >= n.beat && beat < n.beat + n.len);
    if (hit >= 0) t.notes.splice(hit, 1); else { t.notes.push({ beat, note, len: rollLen }); const c = audio(); playNote(c, master!, c.currentTime + 0.02, t.instrument, note + t.octave * 12, Math.min(0.6, rollLen * (60 / th.tempo)), 0.075 * t.volume, t.attack, t.bright); }
    save(); draw();
  };
  rolls.push({ draw }); draw(); return wrap;
}

// ---- the drum grid
function drumGrid(t: Extract<Track, { kind: 'drums' }>) {
  const wrap = el('div', 'grid');
  for (const d of DRUMS) {
    const row = el('div', 'grow'); row.append(el('span', 'glab', d.label));
    const cells = el('div', 'cells');
    for (let k = 0; k < 16; k++) {
      const c = el('button', 'cell l' + (t.grid[d.id]?.[k] ?? 0) + (k % 4 === 0 ? ' beat' : '')); c.title = 'click: off → soft → medium → loud';
      c.onclick = () => { const a = (t.grid[d.id] ||= new Array(16).fill(0)); a[k] = (a[k] + 1) % 4; c.className = 'cell l' + a[k] + (k % 4 === 0 ? ' beat' : ''); if (a[k] > 0) { const cx = audio(); void cx; } save(); };
      cells.append(c);
    }
    row.append(cells); wrap.append(row);
  }
  wrap.append(el('p', 'hint', 'One bar of sixteen steps (four to a beat), repeated in every bar. Click a square to cycle off → soft → medium → loud.'));
  return wrap;
}

// ---------------------------------------------------------------- export
function exportSaved() {
  const th = state[saved!.vi].theme;
  return { game: G.gameId, about: 'Final theme saved on the ' + G.title + ': a tempo, a row of bars (chord root as a MIDI note, quality, special), and tracks (melody notes in beats from the start of the loop; chords / bass patterns; drum grids of 16 steps a bar, 0 off, 1 soft, 2 medium, 3 loud) each played by the named instrument.', variant: 'ABC'[saved!.vi], name: state[saved!.vi].name, theme: th };
}
function copyText(text: string, btn: HTMLElement) { const done = () => { const o = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(() => (btn.textContent = o), 1200); }; if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => fallback(text, done)); else fallback(text, done); }
function fallback(text: string, done: () => void) { const t = el('textarea'); t.value = text; document.body.append(t); t.select(); try { document.execCommand('copy'); done(); } catch { /* */ } t.remove(); }

// space plays / stops from anywhere (not while typing a name)
addEventListener('keydown', (e) => { if (e.code !== 'Space' || (e.target instanceof HTMLInputElement && e.target.type === 'text') || e.target instanceof HTMLTextAreaElement) return; e.preventDefault(); if (!e.repeat) (playing ? stop() : play()); });
addEventListener('keyup', (e) => { if (e.code === 'Space' && !(e.target instanceof HTMLInputElement && e.target.type === 'text')) e.preventDefault(); });
let st = 0; addEventListener('scroll', () => { clearTimeout(st); st = window.setTimeout(() => { scrollSave[String(vi)] = scrollY; save(); }, 250); });
const scope = $<HTMLCanvasElement>('scope'); const sg = scope.getContext('2d')!;
function frame() {
  requestAnimationFrame(frame); const w = (scope.width = scope.clientWidth), h = (scope.height = 60); sg.fillStyle = '#0e1114'; sg.fillRect(0, 0, w, h);
  if (analyser) { const d = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(d); sg.strokeStyle = '#6fd3ff'; sg.beginPath(); for (let i = 0; i < d.length; i++) { const x = (i / d.length) * w, y = (d[i] / 255) * h; i ? sg.lineTo(x, y) : sg.moveTo(x, y); } sg.stroke(); }
  const ph = playhead(); document.querySelectorAll<HTMLElement>('.barcol').forEach((c) => c.classList.toggle('now', !!ph && +c.dataset.bar! === ph.bar));
  if (ph) redrawRolls();
}
document.title = G.title; $('title').textContent = G.title;
render(); frame(); void soloId; void loopStart;
