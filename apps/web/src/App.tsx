import { useEffect } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useRoom } from './room/RoomContext';
import { RequireAccount, RequirePlayer } from './auth/guards';
import { DevStatus } from './components/DevStatus';
import { SoundButton } from './components/SoundButton';
import { GuestPage } from './pages/GuestPage';
import { HistoryPage } from './pages/HistoryPage';
import { LandingPage } from './pages/LandingPage';
import { LobbyPage } from './pages/LobbyPage';
import { LoginPage } from './pages/LoginPage';
import { PlayPage } from './pages/PlayPage';
import { ProfilePage } from './pages/ProfilePage';

export function App() {
  // One browser is one player: whenever this tab holds a seat (a new tab that took it back, or a refresh), it belongs in the room, whatever page it opened on.
  const { room } = useRoom();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { if (room && pathname !== '/room' && pathname !== '/history' && pathname !== '/profile') navigate('/room', { replace: true }); }, [room, pathname, navigate]);
  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/guest" element={<GuestPage />} />
        <Route path="/profile" element={<RequireAccount><ProfilePage /></RequireAccount>} />
        <Route path="/play" element={<RequirePlayer><PlayPage /></RequirePlayer>} />
        <Route path="/room" element={<RequirePlayer><LobbyPage /></RequirePlayer>} />
        <Route path="*" element={<LandingPage />} />
      </Routes>
      <SoundButton />
      <DevStatus />
    </>
  );
}
