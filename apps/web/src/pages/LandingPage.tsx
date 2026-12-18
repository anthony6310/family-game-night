import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function LandingPage() {
  const navigate = useNavigate();
  const { guestName } = useAuth();
  return (
    <main className="page">
      <h1>Family Game Night</h1>
      <p>Grab your phone and play together.</p>
      <button className="primary" onClick={() => navigate(guestName ? '/play' : '/guest')}>
        Play now
      </button>
    </main>
  );
}
