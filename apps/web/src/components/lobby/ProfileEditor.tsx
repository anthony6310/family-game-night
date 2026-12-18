import { useEffect, useState, type FormEvent } from 'react';
import { AVATARS, DISPLAY_NAME_MAX, avatarIdOfUrl, type Player } from '@fgn/shared';
import { Avatar } from '../Avatar';
import { useRoom } from '../../room/RoomContext';

/**
 * Your name and your picture, in the lobby's Me menu (the color is the ColorPicker under it). The server checks and cleans both and everyone sees the change at once; there are no accounts, and the
 * browser just remembers what the server accepted. Only works in the lobby (the server refuses it once a round is running).
 */
export function ProfileEditor({ me, run }: { me: Player; run: (action: Promise<string | null>) => Promise<void> }) {
  const { setProfile } = useRoom();
  const [name, setName] = useState(me.name);
  useEffect(() => setName(me.name), [me.name]); // (the server's cleaned name wins)
  const current = avatarIdOfUrl(me.avatarUrl);
  const changed = name.trim() !== '' && name.trim() !== me.name;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (changed) void run(setProfile({ name: name.trim() }));
  }
  return (
    <section className="profile-editor" aria-label="Your name and picture">
      <form className="profile-name" onSubmit={onSubmit}>
        <label>
          Your name
          <input value={name} maxLength={DISPLAY_NAME_MAX} onChange={(e) => setName(e.target.value)} />
        </label>
        <button disabled={!changed}>Save name</button>
      </form>
      <div className="avatar-grid" role="radiogroup" aria-label="Your picture">
        {AVATARS.map((a) => (
          <button type="button" key={a.id} role="radio" aria-checked={a.id === current} title={a.label} className={a.id === current ? 'avatar-option selected' : 'avatar-option'}
            onClick={() => { if (a.id !== current) void run(setProfile({ avatar: a.id })); }}>
            <Avatar url={a.url} name={a.label} size={56} />
          </button>
        ))}
      </div>
    </section>
  );
}
