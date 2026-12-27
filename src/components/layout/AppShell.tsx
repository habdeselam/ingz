import { LayoutDashboard, Mic, Moon, Sun, Target, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { useApp, type AppRoute } from '../../state/AppContext';
import { Badge } from '../ui/badge';
import { BrandMark } from '../ui/brand-mark';
import { Button } from '../ui/button';
import { Separator } from '../ui/separator';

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
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop Left Rail */}
      <aside
        className="hidden md:flex md:w-64 md:flex-col md:justify-between md:fixed md:inset-y-0 md:left-0 px-4 py-5 bg-[var(--bg-surface)] border-r border-[var(--border-hairline)]"
        aria-label="Primary navigation"
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-2.5">
              <BrandMark />
              <div>
                <p className="text-[15px] font-semibold leading-tight tracking-[-0.02em]">
                  Cadence
                </p>
                <p className="text-[11px] leading-tight text-[var(--ink-tertiary)] mt-0.5">
                  Output coach
                </p>
              </div>
            </div>
            {isOfflineMode ? (
              <Badge variant="outline" className="font-mono-metric text-[10px] px-2 py-0.5">
                Demo
              </Badge>
            ) : null}
          </div>

          <Separator />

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
                  className={cn(
                    'relative flex items-center gap-3 min-h-[42px] px-3 rounded-[9px] text-sm font-medium cursor-pointer transition-colors duration-100',
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--on-accent-soft)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]',
                  )}
                >
                  {active ? (
                    <span
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--accent)]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon size={17} strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            className="w-full justify-start min-h-[40px]"
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? (
              <Moon size={15} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Sun size={15} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
          </Button>

          <button
            type="button"
            onClick={() => setRoute('profile')}
            className="w-full flex items-center gap-2.5 p-2 rounded-[10px] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer text-left"
          >
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--on-accent-soft)] font-mono-metric text-xs font-semibold"
              aria-hidden="true"
            >
              {getInitials(profile?.displayName)}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                {profile?.displayName ?? 'Learner'}
              </p>
              <p className="text-[11px] font-mono-metric text-[var(--ink-tertiary)] truncate">
                {(profile?.nativeLanguages ?? []).length > 0
                  ? `${profile!.nativeLanguages.map((l) => l.slice(0, 2).toUpperCase()).join(' / ')} → EN`
                  : 'Output studio'}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-20 flex items-center justify-between px-4 h-14 pt-safe bg-[var(--bg-surface-glass)] backdrop-blur-md border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-2">
          <BrandMark size="sm" />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">Cadence</span>
          {isOfflineMode ? (
            <Badge variant="outline" className="ml-1 font-mono-metric text-[10px] px-2 py-0">
              Demo
            </Badge>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        >
          {theme === 'light' ? (
            <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Sun size={18} strokeWidth={1.75} aria-hidden="true" />
          )}
        </Button>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 md:ml-64 px-4 py-5 sm:px-6 md:px-10 md:py-8 pb-28 md:pb-12">
        <div className="mx-auto w-full max-w-[1120px]">{children}</div>
      </main>

      {/* Mobile Thumb-Zone Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-20 flex items-stretch justify-around px-2 pb-safe bg-[var(--bg-surface-glass)] backdrop-blur-md border-t border-[var(--border-hairline)]"
        style={{ minHeight: '64px' }}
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
                'flex-1 flex flex-col items-center justify-center gap-1 min-h-[58px] py-1.5 text-[11px] font-medium cursor-pointer transition-colors duration-100',
                active ? 'text-[var(--on-accent-soft)]' : 'text-[var(--ink-secondary)]',
              )}
            >
              <span
                className={cn(
                  'inline-flex items-center justify-center h-7 w-12 rounded-full transition-colors',
                  active ? 'bg-[var(--accent-soft)]' : 'bg-transparent',
                )}
              >
                <Icon size={18} strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
