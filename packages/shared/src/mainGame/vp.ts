import { VP_FREE_FOR_ALL, VP_TEAM_WIN } from './types';

/**
 * The victory points a free-for-all mini-game pays (the main game's currency for the shop and trading): 1st place 3, 2nd 2, 3rd 1 (VP_FREE_FOR_ALL), by the round's scores. Players who tie share the
 * value of the better place they hold (two players tied for first both get 3, and the next player is in 3rd place and gets 1). A draw (`winnerId` null: the game itself said nobody won) pays nothing,
 * and whoever the game named the winner always gets at least the first-place value. Players with a score of 0 or no place in the table get nothing.
 */
export function freeForAllVp(scores: Record<string, number>, winnerId: string | null): Record<string, number> {
  if (winnerId === null) return {};
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const vp: Record<string, number> = {};
  for (const [id, score] of ranked) {
    const place = ranked.findIndex(([, s]) => s === score); // (the best place anybody with this score holds)
    const points = VP_FREE_FOR_ALL[place] ?? 0;
    if (points > 0 && score > 0) vp[id] = points;
  }
  vp[winnerId] = Math.max(vp[winnerId] ?? 0, VP_FREE_FOR_ALL[0]);
  return vp;
}

/** What a team game pays: every member of the winning team gets VP_TEAM_WIN. A draw (no winning team) pays nothing. */
export function teamVp(winningMembers: readonly string[]): Record<string, number> {
  return Object.fromEntries(winningMembers.map((id) => [id, VP_TEAM_WIN]));
}
