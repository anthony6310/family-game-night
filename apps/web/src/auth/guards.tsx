import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

/** Route guard: needs a name (asked for once on the start page). */
export function RequirePlayer({ children }: { children: ReactNode }) {
  const { guestName } = useAuth();
  return guestName ? <>{children}</> : <Navigate to="/" replace />;
}
