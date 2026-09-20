// App shell — Phase 5. Desktop: persistent left sidebar. Mobile: top brand bar +
// bottom tab bar. Wraps every authed screen (docs/design/README.md — Shared Layout).
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { TRACK_BY_ID } from '../lib/constants.js';
import { cn } from '../lib/utils.js';

const NAV = [
  { to: '/', icon: '⚡', label: 'Camp', end: true },
  { to: '/leaderboard', icon: '🏆', label: 'Ranks', end: false },
  { to: '/enroll', icon: '🎯', label: 'Enroll', end: false },
];

// Brand lockup (lime tile + wordmark).
function Logo({ size = 40, stacked = true }) {
  return (
    <div className="flex items-center gap-[11px]">
      <div
        className="grid place-items-center rounded-xl bg-accent-gradient shadow-lime"
        style={{ width: size, height: size, fontSize: size * 0.52 }}
      >
        ⚡
      </div>
      <div className="font-bold text-[16px] leading-[1.05] tracking-[-.3px]">
        {stacked ? (
          <>
            Execution
            <br />
            Camp
          </>
        ) : (
          'Execution Camp'
        )}
      </div>
    </div>
  );
}

export function AppShell({ children, enrollment }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const subtitle = enrollment?.track
    ? `${TRACK_BY_ID[enrollment.track]?.label ?? enrollment.track} · Day ${enrollment.currentDay}`
    : 'No active run';

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-app-shell md:flex">
      {/* ── Desktop sidebar ── */}
      <aside className="hidden md:flex sticky top-0 h-screen w-[248px] flex-none flex-col border-r border-white/[.07] px-5 py-[26px]">
        <div className="px-1.5 pb-[26px]">
          <Logo />
        </div>

        <nav className="flex flex-col gap-[5px]">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-[11px] rounded-xl px-[13px] py-[11px] text-left text-[13.5px] font-semibold transition-colors',
                  isActive ? 'bg-lime/[.14] text-lime' : 'text-ink/60 hover:text-ink/80'
                )
              }
            >
              <span className="w-[22px] text-center text-[16px]">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex items-center gap-[11px] rounded-[14px] ec-card p-3">
          <div className="h-[34px] w-[34px] flex-none rounded-[10px] bg-accent-gradient" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold">{user?.displayName ?? 'you'}</div>
            <div className="truncate text-[11px] text-ink/50">{subtitle}</div>
          </div>
          <button
            onClick={handleLogout}
            title="Log out"
            className="text-[15px] text-ink/40 hover:text-danger"
          >
            ⏻
          </button>
        </div>
      </aside>

      {/* ── Mobile top brand bar ── */}
      <header className="md:hidden flex items-center justify-between px-6 pt-4 pb-2">
        <span className="text-[12.5px] font-bold tracking-[.5px] text-ink/70">⚡ EXECUTION&nbsp;CAMP</span>
        <button onClick={handleLogout} className="text-[13px] font-semibold text-ink/50 hover:text-danger">
          Log out
        </button>
      </header>

      {/* ── Main content ── */}
      <main className="min-w-0 flex-1 px-5 pb-24 pt-2 md:max-w-[1180px] md:px-10 md:pb-12 md:pt-[30px]">
        {children}
      </main>

      {/* ── Mobile bottom tab bar ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 flex border-t border-white/[.07] bg-[rgba(8,6,20,.72)] backdrop-blur-md">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              cn(
                'flex flex-1 flex-col items-center gap-[3px] py-3 pb-6 text-[9.5px] font-semibold uppercase tracking-[1px]',
                isActive ? 'text-lime' : 'text-ink/40'
              )
            }
          >
            <span className="text-[16px]">{n.icon}</span>
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export { Logo };
export default AppShell;
