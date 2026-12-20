/**
 * TEAM games (GAME_RULES.md #17): a few games are played in two teams instead of everyone for themselves. There are only ever two teams, with fixed colors.
 * Everyone starts on a random team; if the host allows swapping, players can pick a side.
 */
export const TEAM_IDS = ['yellow', 'purple'] as const;
export type TeamId = (typeof TEAM_IDS)[number];
/**
 * The ids stay 'yellow' and 'purple' (they are what the server and the games key on); what players SEE is Team Pink and Team Mint, in the colors of the game's UI theme (the diner pink and the mint of apps/web styles.css).
 * `TEAM_INK` is the same two colors darkened enough to read as TEXT on the light menu screens.
 */
export const TEAM_COLORS: Record<TeamId, string> = { yellow: '#d9667f', purple: '#7fe0c0' };
export const TEAM_INK: Record<TeamId, string> = { yellow: '#b03a5a', purple: '#1c8a6a' };
export const TEAM_NAMES: Record<TeamId, string> = { yellow: 'Team Pink', purple: 'Team Mint' };
export const isTeamId = (v: unknown): v is TeamId => v === 'yellow' || v === 'purple';
/** What a team is called in a game (the game may name them, e.g. The Roaches / The Sandal), or the usual Team Pink / Team Mint. */
export const teamNamesFor = (names: { yellow: string; purple: string } | undefined): Record<TeamId, string> => names ?? TEAM_NAMES;
