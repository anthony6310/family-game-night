/**
 * TEMPORARY STAGING PAGE (MVP 7): the main game's table screen with made-up data, so it can be looked at without a server.
 *   /stage-table.html?players=5&mine=0&active=1&hand=6&bowl=3
 * Delete this file, its html and src/stage/ when the table is approved.
 */
import { createRoot } from 'react-dom/client';
import { INGREDIENTS, PLAYER_COLORS, getRecipe, type MainGameView, type RoomState } from '@fgn/shared';
import MainGameScreen from '../components/mainGame/MainGameScreen';
import { AuthProvider } from '../auth/AuthContext';
import { RoomProvider } from '../room/RoomContext';
import '../styles.css';

const q = new URLSearchParams(location.search);
const n = Math.min(8, Math.max(2, Number(q.get('players') ?? '5')));
const mine = Math.min(n - 1, Number(q.get('mine') ?? '0'));
const active = Number(q.get('active') ?? '0');
const handSize = Number(q.get('hand') ?? '5');
const bowlSize = Number(q.get('bowl') ?? '3');
const names = ['Ann', 'Bob', 'Cy', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];
const ids = Array.from({ length: n }, (_, i) => `p${i}`);
const NOW = Date.now();
const recipe = getRecipe((q.get('recipe') ?? 'margherita-pizza') as never);
const ing = INGREDIENTS.map((i) => i.id);
const players = ids.map((id, i) => ({ id, name: names[i], avatarUrl: `/avatars/${['fox', 'panda', 'frog', 'robot', 'cat', 'owl', 'octopus', 'unicorn'][i]}.svg` }));
const room = { players, hostId: ids[0], colors: Object.fromEntries(ids.map((id, i) => [id, PLAYER_COLORS[i]])), phase: 'turns', offlineIds: [] } as unknown as RoomState;
const main = {
  round: 2, order: ids, activeId: ids[active], ap: 2, turnEndsAt: NOW + 42_000, roundComplete: false, winnerId: null, deckCount: Number(q.get('deck') ?? '38'), discard: ing.slice(0, 6),
  players: Object.fromEntries(ids.map((id, i) => [id, { handCount: 4, vp: i, bowl: (i === mine ? recipe.ingredients : ing.slice(i, i + 5)).slice(0, bowlSize) }])),
  you: { hand: ing.slice(8, 8 + handSize).map((ingredient, id) => ({ id, ingredient })).concat(recipe.ingredients.slice(bowlSize, bowlSize + 1).map((ingredient) => ({ id: 99, ingredient }))).slice(0, handSize), recipe: recipe.id }, recipes: null,
  log: [{ seq: 1, playerId: ids[1], kind: 'draw' }, { seq: 2, playerId: ids[1], kind: 'play', ingredient: 'garlic' }, { seq: 3, playerId: ids[0], kind: 'discard', ingredient: 'lemon' }],
} as unknown as MainGameView;

createRoot(document.getElementById('root')!).render(
  <AuthProvider><RoomProvider><MainGameScreen room={room} main={main} selfId={ids[mine]} serverNow={Date.now} error={null} run={async () => undefined} onLeave={() => undefined} /></RoomProvider></AuthProvider>,
);
