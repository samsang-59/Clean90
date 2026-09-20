// App + routes — Phase 5. Public auth pages, and protected app pages nested under a
// single persistent ProtectedLayout (shared shell + one enrollment fetch).
//   /login, /register        (public)
//   /                        Dashboard (or Enroll redirect / cooldown)
//   /enroll, /leaderboard    protected
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import ProtectedLayout from './components/ProtectedLayout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Enroll from './pages/Enroll.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Leaderboard from './pages/Leaderboard.jsx';

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-app-shell">
      <div className="grid h-12 w-12 animate-pulse place-items-center rounded-xl bg-accent-gradient text-2xl shadow-lime">
        ⚡
      </div>
    </div>
  );
}

// Public-only pages (login/register) bounce authed users to the app.
function PublicOnly({ children }) {
  const { isAuthed, loading } = useAuth();
  if (loading) return <Splash />;
  if (isAuthed) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnly>
            <Login />
          </PublicOnly>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnly>
            <Register />
          </PublicOnly>
        }
      />

      {/* Protected pages share one persistent shell + enrollment fetch. */}
      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/enroll" element={<Enroll />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
