/** TEMPORARY STAGING PAGE (MVP 9): /stage-table.html?players=5&t=8&recipe=lemon-cake&host=1  (t = seconds into the win sequence; t>=11 is the leaderboard). Delete with src/stage/ when approved. */
import { createRoot } from 'react-dom/client';
import { PLAYER_COLORS, RECIPES, getRecipe, type MainGameView, type RoomState } from '@fgn/shared';
import MainGameScreen from '../components/mainGame/MainGameScreen';
import { AuthProvider } from '../auth/AuthContext';
import { RoomProvider } from '../room/RoomContext';
import '../styles.css';

const q = new URLSearchParams(location.search);
const n = Math.min(8, Math.max(2, Number(q.get('players') ?? '5')));
const t = Number(q.get('t') ?? '8');
const winner = Number(q.get('winner') ?? '1');
const names = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];
const ids = Array.from({ length: n }, (_, i) => `p${i}`);
const NOW = Date.now();
const recipeIds = ids.map((_, i) => RECIPES[(RECIPES.findIndex((r) => r.id === q.get('recipe')) + i + RECIPES.length) % RECIPES.length].id);
if (!q.get('recipe')) recipeIds.forEach((_, i) => { recipeIds[i] = RECIPES[i].id; });
const players = ids.map((id, i) => ({ id, name: names[i], avatarUrl: `/avatars/${['fox', 'panda', 'frog', 'robot', 'cat', 'owl', 'octopus', 'unicorn'][i]}.svg` }));
const room = { players, hostId: q.get('host') ? ids[0] : 'x', colors: Object.fromEntries(ids.map((id, i) => [id, PLAYER_COLORS[i]])), phase: t >= 11 ? 'leaderboard' : 'win', winStartsAt: NOW - t * 1000, winEndsAt: NOW + (11 - t) * 1000, offlineIds: [] } as unknown as RoomState;
const bowls = Object.fromEntries(ids.map((id, i) => { const r = getRecipe(recipeIds[i]); return [id, { handCount: 3, vp: i, bowl: i === winner ? [...r.ingredients] : r.ingredients.slice(0, (i * 2) % 5) }]; }));
const main = { round: 3, order: ids, activeId: null, ap: 0, freePlays: 0, trade: null, turnEndsAt: NOW, roundComplete: false, winnerId: ids[winner], deckCount: 20, discard: [], players: bowls, you: { hand: [], recipe: recipeIds[0] },
  recipes: Object.fromEntries(ids.map((id, i) => [id, recipeIds[i]])), log: [] } as unknown as MainGameView;
createRoot(document.getElementById('root')!).render(
  <AuthProvider><RoomProvider><MainGameScreen room={room} main={main} selfId={ids[0]} serverNow={Date.now} error={null} run={async () => undefined} onLeave={() => undefined} /></RoomProvider></AuthProvider>,
);
