import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AVATARS, isAvatarId, type AvatarId } from '@fgn/shared';

/**
 * Who this browser is. There are no accounts and no database: a player is a name and a preset avatar kept in this browser's localStorage (every tab shares them: one browser is one player), plus
 * the signed identity token the server hands out (kept by RoomContext). The name is asked for once (GuestPage); both can be changed in the lobby (see ProfileEditor), and the room keeps
 * these in step with what the server accepted.
 */
const NAME_KEY = 'fgn.guestName';
const AVATAR_KEY = 'fgn.avatar';

interface IdentityState {
  /** The player's name, or null before they have entered one (they are then sent to enter it). */
  guestName: string | null;
  /** The player's preset avatar. Everyone has one: a random preset is picked the first time. */
  avatar: AvatarId;
  setGuestName: (name: string | null) => void;
  setAvatar: (avatar: AvatarId) => void;
  /** Forget the name (the avatar is kept): back to the start page. */
  forgetMe: () => void;
}

const IdentityContext = createContext<IdentityState | null>(null);

function read(key: string): string | null {
  try {
    return localStorage.getItem(key); // (shared by every tab of this browser, like the signed id)
  } catch {
    return null; // storage can be blocked (private mode)
  }
}
function write(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* ignore: the value still works in memory for this page load */
  }
}
function readAvatar(): AvatarId {
  const saved = read(AVATAR_KEY);
  if (isAvatarId(saved)) return saved;
  const random = AVATARS[Math.floor(Math.random() * AVATARS.length)].id;
  write(AVATAR_KEY, random);
  return random;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [guestName, setGuestNameState] = useState<string | null>(() => read(NAME_KEY));
  const [avatar, setAvatarState] = useState<AvatarId>(readAvatar);

  // Another tab of this browser changed the name or avatar: this one follows (it is one player).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === NAME_KEY) setGuestNameState(e.newValue);
      if (e.key === AVATAR_KEY && isAvatarId(e.newValue)) setAvatarState(e.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setGuestName = useCallback((name: string | null) => { setGuestNameState(name); write(NAME_KEY, name); }, []);
  const setAvatar = useCallback((next: AvatarId) => { setAvatarState(next); write(AVATAR_KEY, next); }, []);
  const forgetMe = useCallback(() => setGuestName(null), [setGuestName]);

  return <IdentityContext.Provider value={{ guestName, avatar, setGuestName, setAvatar, forgetMe }}>{children}</IdentityContext.Provider>;
}

export function useAuth(): IdentityState {
  const ctx = useContext(IdentityContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
