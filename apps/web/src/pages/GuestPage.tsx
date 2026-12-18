import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { DISPLAY_NAME_MAX } from '@fgn/shared';
import { useAuth } from '../auth/AuthContext';

/** Everyone only picks a name here (the avatar and color are chosen in the lobby). It stays in this browser (localStorage, shared by all its tabs); nothing is saved anywhere else. */
export function GuestPage() {
  const navigate = useNavigate();
  const { setGuestName } = useAuth();
  const [name, setName] = useState('');

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setGuestName(trimmed);
    navigate('/play');
  }

  return (
    <main className="page">
      <h1>What's your name?</h1>
      <form onSubmit={onSubmit}>
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={DISPLAY_NAME_MAX} autoFocus />
        </label>
        <button className="primary" disabled={!name.trim()}>Continue</button>
      </form>
      <button className="link" onClick={() => navigate('/')}>Back</button>
    </main>
  );
}
