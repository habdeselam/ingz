import { LayoutGrid, Mic, Moon, Sun, Target, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { useApp, type AppRoute } from '../../state/AppContext';
import { Badge } from '../ui/badge';
import { BrandMark } from '../ui/brand-mark';
import { Button } from '../ui/button';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: typeof LayoutGrid;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'practice', label: 'Practice', icon: Mic },
  { id: 'weaknesses', label: 'Weaknesses', icon: Target },
  { id: 'profile', label: 'Profile', icon: User },
];

function getInitials(name?: string): string {
  const cleaned = (name ?? 'Learner').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function AppShell({ children }: { children: ReactNode }) {
  const { route, setRoute, theme, toggleTheme, profile, isOfflineMode } = useApp();

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop Floating Glass Pill Navbar (Zero Left Sidebar) */}
      <div className="hidden md:block sticky top-4 z-30 px-6">
        <header
          className="mx-auto max-w-[1160px] h-16 px-4 rounded-full bg-[var(--bg-surface-glass)] backdrop-blur-xl border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] flex items-center justify-between gap-4"
          aria-label="Primary navigation"
        >
          <button
            type="button"
            onClick={() => setRoute('dashboard')}
            className="flex items-center gap-2.5 pl-1 pr-2 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <BrandMark />
            <span className="text-[17px] font-extrabold tracking-[-0.03em] text-[var(--ink-primary)]">
              Cadence
            </span>
            {isOfflineMode ? (
              <Badge variant="accent" className="text-[10px] px-2 py-0.5 font-mono-metric">
                Demo
              </Badge>
            ) : null}
          </button>

          <nav className="flex items-center gap-1 rounded-full bg-[var(--bg-inset)] p-1.5">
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
                  className={cn(
                    'inline-flex items-center gap-2 min-h-[38px] px-4 rounded-full text-sm font-semibold cursor-pointer transition-[background-color,color,box-shadow] duration-150',
                    active
                      ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-ink)] shadow-sm'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]/70',
                  )}
                >
                  <Icon size={15} strokeWidth={2} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="icon"
              onClick={toggleTheme}
              className="h-10 w-10 min-h-[40px] min-w-[40px]"
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? (
                <Moon size={16} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Sun size={16} strokeWidth={2} aria-hidden="true" />
              )}
            </Button>

            <button
              type="button"
              onClick={() => setRoute('profile')}
              className="inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--on-accent-soft)] font-mono-metric text-[11px] font-bold"
                aria-hidden="true"
              >
                {getInitials(profile?.displayName)}
              </span>
              <span className="text-xs font-bold text-[var(--ink-primary)] max-w-[110px] truncate">
                {profile?.displayName ?? 'Learner'}
              </span>
            </button>
          </div>
        </header>
      </div>

      {/* Mobile Floating Top Capsule */}
      <div className="md:hidden sticky top-2.5 z-30 px-3 pt-safe">
        <header className="h-14 px-3 rounded-full bg-[var(--bg-surface-glass)] backdrop-blur-xl border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] flex items-center justify-between">
          <div className="flex items-center gap-2 pl-1">
            <BrandMark size="sm" />
            <span className="text-[16px] font-extrabold tracking-[-0.03em]">Cadence</span>
            {isOfflineMode ? (
              <Badge variant="accent" className="text-[10px] px-2 py-0.5 font-mono-metric">
                Demo
              </Badge>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="h-10 w-10 min-h-[40px] min-w-[40px]"
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? (
              <Moon size={18} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Sun size={18} strokeWidth={2} aria-hidden="true" />
            )}
          </Button>
        </header>
      </div>

      {/* Airy Centered Consumer Canvas */}
      <main className="flex-1 w-full min-w-0 px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-28 md:pb-14">
        <div className="mx-auto w-full max-w-[1160px]">{children}</div>
      </main>

      {/* Mobile Floating Capsule Bottom Dock */}
      <div className="md:hidden fixed bottom-3 inset-x-3 z-30 pb-safe pointer-events-none">
        <nav
          className="pointer-events-auto flex items-stretch justify-around gap-1 px-2 py-1.5 rounded-full bg-[var(--bg-surface-glass)] backdrop-blur-xl border border-[var(--border-hairline)] shadow-[0_14px_34px_-10px_rgba(15,23,42,0.22)]"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id || (item.id === 'dashboard' && route === 'placement');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[50px] py-1.5 rounded-full text-[10px] font-bold cursor-pointer transition-colors',
                  active
                    ? 'bg-[var(--accent)] text-white shadow-[0_6px_16px_-6px_rgba(37,99,235,0.55)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                )}
              >
                <Icon size={17} strokeWidth={active ? 2.25 : 2} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
