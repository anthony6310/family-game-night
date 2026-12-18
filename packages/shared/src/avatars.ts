/**
 * The avatars a player can pick: preset pictures only (files in apps/web/public/avatars), no uploads and no database. Everyone gets one when they first play (a random preset, kept in the
 * browser) and can change it in the lobby. The server only ever accepts an id from this list.
 */
export const AVATARS = [
  { id: 'fox', label: 'Fox', url: '/avatars/fox.svg' },
  { id: 'panda', label: 'Panda', url: '/avatars/panda.svg' },
  { id: 'frog', label: 'Frog', url: '/avatars/frog.svg' },
  { id: 'robot', label: 'Robot', url: '/avatars/robot.svg' },
  { id: 'cat', label: 'Cat', url: '/avatars/cat.svg' },
  { id: 'owl', label: 'Owl', url: '/avatars/owl.svg' },
  { id: 'octopus', label: 'Octopus', url: '/avatars/octopus.svg' },
  { id: 'unicorn', label: 'Unicorn', url: '/avatars/unicorn.svg' },
] as const;

export type AvatarId = (typeof AVATARS)[number]['id'];

export const isAvatarId = (value: unknown): value is AvatarId => AVATARS.some((a) => a.id === value);
export const avatarUrlOf = (id: AvatarId): string => AVATARS.find((a) => a.id === id)!.url;
/** The id of the avatar whose picture is at `url`, if it is one of the presets. */
export const avatarIdOfUrl = (url: string | null | undefined): AvatarId | null => AVATARS.find((a) => a.url === url)?.id ?? null;
