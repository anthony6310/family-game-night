import { useEffect } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useRoom } from './room/RoomContext';
import { RequirePlayer } from './auth/guards';
import { KitchenBackdrop } from './components/kitchen/KitchenBackdrop';
import { SoundButton } from './components/SoundButton';
import { GuestPage } from './pages/GuestPage';
import { LandingPage } from './pages/LandingPage';
import { LobbyPage } from './pages/LobbyPage';
import { PlayPage } from './pages/PlayPage';

export function App() {
  // One browser is one player: whenever this tab holds a seat (a new tab that took it back, or a refresh), it belongs in the room, whatever page it opened on.
  const { room } = useRoom();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { if (room && pathname !== '/room') navigate('/room', { replace: true }); }, [room, pathname, navigate]);
  return (
    <>
      <KitchenBackdrop />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/guest" element={<GuestPage />} />
        <Route path="/play" element={<RequirePlayer><PlayPage /></RequirePlayer>} />
        <Route path="/room" element={<RequirePlayer><LobbyPage /></RequirePlayer>} />
        <Route path="*" element={<LandingPage />} />
      </Routes>
      <SoundButton />
    </>
  );
}
