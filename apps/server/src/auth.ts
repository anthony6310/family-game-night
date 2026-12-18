import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { DISPLAY_NAME_MAX, type HandshakeAuth, type Player } from '@fgn/shared';
import { avatarUrlFor, cleanDisplayName, randomAvatarUrl } from './profile';

/** Thrown with a message that is safe to show to the player. */
export class AuthError extends Error {}

// A player's identity: `guest_<uuid>`, signed with a secret only the server knows, so the browser can keep it and prove it is the same player after a refresh (and nobody can make one up).
// The secret is GUEST_TOKEN_SECRET if set, otherwise a random one made when the server starts (a restart then makes every old token invalid: players simply get a new identity).
const guestSecret = process.env.GUEST_TOKEN_SECRET || randomBytes(32).toString('hex');
export function signGuestId(id: string): string {
  return `${id}.${createHmac('sha256', guestSecret).update(id).digest('base64url')}`;
}
/** The guest id inside a token, if the token is genuine; otherwise null. */
export function verifyGuestToken(token: unknown): string | null {
  if (typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot < 0) return null;
  const id = token.slice(0, dot), given = Buffer.from(token.slice(dot + 1)), wanted = Buffer.from(createHmac('sha256', guestSecret).update(id).digest('base64url'));
  return /^guest_[0-9a-f-]{36}$/.test(id) && given.length === wanted.length && timingSafeEqual(given, wanted) ? id : null;
}

/**
 * Turns the handshake into a trusted Player. There are no accounts and no database: a player is a name and a preset avatar (both kept in their browser and sent here, then cleaned and checked),
 * plus a signed id that keeps them the same player across a refresh. Nothing is stored anywhere.
 */
export async function authenticate(auth: HandshakeAuth | undefined): Promise<Player> {
  const name = cleanDisplayName(auth?.guestName);
  if (!name) throw new AuthError(`Enter a name (1-${DISPLAY_NAME_MAX} characters).`);
  return {
    id: verifyGuestToken(auth?.guestToken) ?? `guest_${randomUUID()}`, // (a genuine token keeps the same identity across a refresh)
    name,
    avatarUrl: avatarUrlFor(auth?.avatar) ?? randomAvatarUrl(),
  };
}
