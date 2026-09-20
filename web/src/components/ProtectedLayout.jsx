// ProtectedLayout — Phase 5 (refactor). One persistent shell for every authed page:
// holds the auth guard, keeps the sidebar/tab bar mounted across navigation, and
// fetches the enrollment ONCE — shared to pages via Outlet context so they stop
// refetching it independently. This is what makes navigation feel smooth and makes
// `Nav` a true shared shell (08-frontend-pages.md).
import { useCallback, useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { AppShell } from './Nav.jsx';
import { api } from '../lib/api.js';

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-app-shell">
      <div className="grid h-12 w-12 animate-pulse place-items-center rounded-xl bg-accent-gradient text-2xl shadow-lime">
        ⚡
      </div>
    </div>
  );
}

export default function ProtectedLayout() {
  const { isAuthed, loading } = useAuth();
  const location = useLocation();
  const [enrollment, setEnrollment] = useState(undefined); // undefined = not loaded yet
  const [enrollmentLoading, setEnrollmentLoading] = useState(true);

  const reloadEnrollment = useCallback(async () => {
    setEnrollmentLoading(true);
    try {
      const e = await api.myEnrollment(); // active state | { cooldownUntil } | null
      setEnrollment(e);
      return e;
    } catch {
      setEnrollment(null);
      return null;
    } finally {
      setEnrollmentLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthed) reloadEnrollment();
  }, [isAuthed, reloadEnrollment]);

  if (loading) return <Splash />;
  if (!isAuthed) return <Navigate to="/login" replace state={{ from: location }} />;

  // Only the active run carries a track/day for the sidebar chip.
  const chipEnrollment = enrollment && enrollment.status === 'active' ? enrollment : null;

  return (
    <AppShell enrollment={chipEnrollment}>
      <Outlet context={{ enrollment, enrollmentLoading, setEnrollment, reloadEnrollment }} />
    </AppShell>
  );
}
