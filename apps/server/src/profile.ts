import { randomInt } from 'node:crypto';
import { AVATARS, DISPLAY_NAME_MAX, avatarUrlOf, isAvatarId } from '@fgn/shared';

/**
 * A player's display name from whatever a phone sent: only text, with control characters and the invisible direction-changing ones removed (so a name can't be hidden or flipped), whitespace
 * tidied and cut to DISPLAY_NAME_MAX. Returns null when nothing usable is left (or it is not text at all). Names are always drawn as plain text, never as markup.
 */
export function cleanDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw
    .replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁯﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, DISPLAY_NAME_MAX)
    .trim();
  return name || null;
}

/** The picture of a preset avatar id, or null if the value is not a preset. */
export const avatarUrlFor = (avatar: unknown): string | null => (isAvatarId(avatar) ? avatarUrlOf(avatar) : null);

/** A random preset (for someone who has not picked one yet, or sent something that is not a preset). */
export const randomAvatarUrl = (): string => AVATARS[randomInt(AVATARS.length)].url;
