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
      {/* Desktop Floating Glass Pill Top Bar (No Left Sidebar) */}
      <div className="hidden md:block sticky top-3 z-30 px-6 lg:px-8">
        <header
          className="mx-auto max-w-[1200px] h-16 px-4 rounded-full bg-[var(--bg-surface-glass)] backdrop-blur-xl border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] flex items-center justify-between gap-4"
          aria-label="Primary navigation"
        >
          <button
            type="button"
            onClick={() => setRoute('dashboard')}
            className="flex items-center gap-2.5 pl-1.5 pr-2 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vermilion)]"
          >
            <BrandMark />
            <span className="font-display text-[20px] font-semibold tracking-[-0.03em] leading-none text-[var(--ink-primary)]">
              Cadence
            </span>
            {isOfflineMode ? (
              <Badge variant="vermilion" className="text-[10px] px-2 py-0.5 font-mono-metric">
                Demo
              </Badge>
            ) : null}
          </button>

          <nav className="flex items-center gap-1 rounded-full bg-[var(--bg-inset)] p-1 border border-[var(--border-hairline)]">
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
                    'inline-flex items-center gap-2 min-h-[38px] px-4 rounded-full text-[13px] font-semibold cursor-pointer transition-[background-color,color] duration-150 whitespace-nowrap',
                    active
                      ? 'bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                  )}
                >
                  <Icon size={14} strokeWidth={2} aria-hidden="true" />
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
                <Moon size={15} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Sun size={15} strokeWidth={2} aria-hidden="true" />
              )}
            </Button>

            <button
              type="button"
              onClick={() => setRoute('profile')}
              className="inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--obsidian-canvas)] text-[var(--obsidian-ink)] dark:bg-[#f7f7f5] dark:text-[#090a0f] font-mono-metric text-[11px] font-semibold"
                aria-hidden="true"
              >
                {getInitials(profile?.displayName)}
              </span>
              <span className="text-xs font-semibold text-[var(--ink-primary)] max-w-[110px] truncate">
                {profile?.displayName ?? 'Learner'}
              </span>
            </button>
          </div>
        </header>
      </div>

      {/* Mobile Floating Top Capsule */}
      <div className="md:hidden sticky top-2.5 z-30 px-3 pt-safe">
        <header className="h-14 px-3.5 rounded-full bg-[var(--bg-surface-glass)] backdrop-blur-xl border border-[var(--border-hairline)] shadow-[var(--surface-shadow)] flex items-center justify-between">
          <button
            type="button"
            onClick={() => setRoute('dashboard')}
            className="flex items-center gap-2 cursor-pointer"
          >
            <BrandMark size="sm" />
            <span className="font-display text-[18px] font-semibold tracking-[-0.03em]">
              Cadence
            </span>
            {isOfflineMode ? (
              <Badge variant="vermilion" className="text-[10px] px-2 py-0.5 font-mono-metric">
                Demo
              </Badge>
            ) : null}
          </button>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="h-9 w-9 min-h-[36px] min-w-[36px]"
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? (
              <Moon size={17} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Sun size={17} strokeWidth={2} aria-hidden="true" />
            )}
          </Button>
        </header>
      </div>

      {/* Centered Editorial Workspace */}
      <main className="flex-1 w-full min-w-0 px-4 sm:px-6 lg:px-8 pt-5 md:pt-7 pb-28 md:pb-16">
        <div className="mx-auto w-full max-w-[1200px]">{children}</div>
      </main>

      {/* Mobile Floating Pitch Obsidian Capsule Bottom Dock */}
      <div className="md:hidden fixed bottom-3 inset-x-3 z-30 pb-safe pointer-events-none">
        <nav
          className="pointer-events-auto flex items-stretch justify-around gap-1 px-2 py-1.5 rounded-full bg-[#090a0f]/95 backdrop-blur-xl border border-[#232632] shadow-[0_18px_36px_-12px_rgba(9,10,15,0.6)]"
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
                  'flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1.5 rounded-full text-[10px] font-semibold cursor-pointer transition-colors',
                  active ? 'bg-[#f7f7f5] text-[#090a0f]' : 'text-[#a4a6b0] hover:text-[#f7f7f5]',
                )}
              >
                <Icon size={16} strokeWidth={active ? 2.25 : 2} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
