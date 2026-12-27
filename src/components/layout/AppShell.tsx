import { LayoutDashboard, Mic, Moon, Sun, Target, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp, type AppRoute } from '../../state/AppContext';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'practice', label: 'Practice', icon: Mic },
  { id: 'weaknesses', label: 'Weaknesses', icon: Target },
  { id: 'profile', label: 'Profile', icon: User },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { route, setRoute, theme, toggleTheme, profile, isOfflineMode } = useApp();

  return (
    <div
      className="min-h-[100dvh] flex flex-col md:flex-row"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}
    >
      {/* Desktop Left Rail */}
      <aside
        className="hidden md:flex md:w-60 md:flex-col md:justify-between md:fixed md:inset-y-0 md:left-0 px-4 py-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderRight: '1px solid var(--border-hairline)',
        }}
        aria-label="Primary navigation"
      >
        <div>
          <div className="flex items-center gap-2.5 px-2 mb-8">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg font-mono-metric text-sm font-semibold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
              aria-hidden="true"
            >
              C
            </span>
            <div>
              <p className="text-sm font-semibold leading-tight tracking-tight">Cadence</p>
              <p className="text-xs leading-tight" style={{ color: 'var(--ink-secondary)' }}>
                Output coach
              </p>
            </div>
          </div>

          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                route === item.id || (item.id === 'dashboard' && route === 'placement');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoute(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className="flex items-center gap-3 min-h-[44px] px-3 rounded-lg text-sm font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                  }}
                >
                  <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div
          className="flex flex-col gap-3 pt-4"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          {isOfflineMode ? (
            <p
              className="px-3 py-1.5 rounded-lg text-xs font-mono-metric"
              style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--ink-secondary)' }}
            >
              Local mock mode
            </p>
          ) : null}
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-secondary w-full justify-start"
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? (
              <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
          </button>
          <p className="px-2 text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
            Signed in as {profile?.displayName ?? 'Learner'}
          </p>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header
        className="md:hidden sticky top-0 z-20 flex items-center justify-between px-4 h-14 pt-safe"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-hairline)',
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-md font-mono-metric text-xs font-semibold"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
            aria-hidden="true"
          >
            C
          </span>
          <span className="text-sm font-semibold tracking-tight">Cadence</span>
          {isOfflineMode ? (
            <span
              className="ml-1 px-2 py-0.5 rounded-full text-[11px] font-mono-metric"
              style={{ backgroundColor: 'var(--bg-inset)', color: 'var(--ink-secondary)' }}
            >
              Mock
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-11 w-11 items-center justify-center rounded-lg cursor-pointer"
          style={{ color: 'var(--ink-secondary)' }}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        >
          {theme === 'light' ? (
            <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Sun size={18} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:ml-60 px-4 py-6 md:px-10 md:py-8 pb-24 md:pb-12">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>

      {/* Mobile Thumb-Zone Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-20 flex items-stretch justify-around pb-safe"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderTop: '1px solid var(--border-hairline)',
          minHeight: '64px',
        }}
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              aria-current={active ? 'page' : undefined}
              className="flex-1 flex flex-col items-center justify-center gap-1 min-h-[56px] text-xs font-medium cursor-pointer"
              style={{ color: active ? 'var(--accent)' : 'var(--ink-secondary)' }}
            >
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
