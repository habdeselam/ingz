import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { SkillLevel, SkillType, ThemeMode, UserProfile } from '../domain/types';
import { getRuntimeServices, type RuntimeServices } from '../services/runtimeFactory';

export type AppRoute = 'dashboard' | 'practice' | 'weaknesses' | 'profile' | 'placement';
export type PracticeTab = 'listening' | 'speaking' | 'thinking' | 'writing';

export interface AuthActionResult {
  error: string | null;
  message?: string | null;
}

interface AppContextValue {
  runtime: RuntimeServices;
  profile: UserProfile | null;
  skills: SkillLevel[];
  isOfflineMode: boolean;
  isLoading: boolean;
  theme: ThemeMode;
  route: AppRoute;
  practiceTab: PracticeTab;
  setRoute: (route: AppRoute) => void;
  setPracticeTab: (tab: PracticeTab) => void;
  toggleTheme: () => void;
  signInDemo: (displayName: string, interests: string[]) => void;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<AuthActionResult>;
  sendMagicLink: (email: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  refreshSkills: () => Promise<void>;
  updateInterests: (interests: string[]) => Promise<void>;
  getSkillLevel: (skill: SkillType) => SkillLevel | undefined;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_STORAGE_KEY = 'cadence_theme_v1';

function readInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage read errors.
  }
  return 'light';
}

function sanitizeAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Wait a moment and try again.';
  }
  if (lower.includes('password')) {
    return 'Password does not meet security requirements (minimum 8 characters).';
  }
  return 'Authentication failed. Check your details and try again.';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const runtime = useMemo(() => getRuntimeServices(), []);
  const offline = runtime.useMocks;

  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [skills, setSkills] = useState<SkillLevel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [practiceTab, setPracticeTab] = useState<PracticeTab>('speaking');

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    void window.getComputedStyle(root).backgroundColor;
    const rafId = window.requestAnimationFrame(() => {
      root.classList.remove('theme-switching');
    });
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors.
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      root.classList.remove('theme-switching');
    };
  }, [theme]);

  const hydrateUser = useCallback(
    async (userId: string) => {
      const [loadedProfile, loadedSkills] = await Promise.all([
        runtime.repository.getProfile(userId),
        runtime.repository.getSkillLevels(userId),
      ]);
      if (loadedProfile) {
        setProfile(loadedProfile);
        setSkills(loadedSkills);
      }
    },
    [runtime.repository],
  );

  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        if (runtime.useMocks) {
          const activeUserId = runtime.repository.getActiveUserId();
          if (activeUserId) {
            const [storedProfile, storedSkills] = await Promise.all([
              runtime.repository.getProfile(activeUserId),
              runtime.repository.getSkillLevels(activeUserId),
            ]);
            if (storedProfile && active) {
              setProfile(storedProfile);
              setSkills(storedSkills);
            }
          }
          if (active) setIsLoading(false);
          return;
        }

        const client = runtime.supabaseClient;
        if (client) {
          const { data } = await client.auth.getSession();
          const userId = data.session?.user?.id;
          if (userId && active) {
            runtime.repository.setActiveUserId(userId);
            await hydrateUser(userId);
          }
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [hydrateUser, runtime]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      if (profile) {
        void runtime.repository
          .updateProfile(profile.id, { preferredTheme: next })
          .then((updated) => setProfile(updated))
          .catch(() => {
            // Leave local theme toggle responsive even if remote profile sync fails temporarily.
          });
      }
      return next;
    });
  }, [profile, runtime.repository]);

  const signInDemo = useCallback(
    (displayName: string, interests: string[]) => {
      if (!runtime.useMocks) return;
      const cleanName = displayName.trim() || 'Learner';
      const cleanInterests =
        interests.length > 0 ? interests : ['technology', 'design', 'career', 'psychology'];
      const { profile: demoProfile, skills: demoSkills } = runtime.repository.ensureDemoUser(
        cleanName,
        cleanInterests,
      );
      void runtime.repository
        .updateProfile(demoProfile.id, {
          displayName: cleanName,
          interests: cleanInterests,
        })
        .then((updated) => {
          setProfile(updated);
        });
      setProfile({ ...demoProfile, displayName: cleanName, interests: cleanInterests });
      setSkills(demoSkills);
      setRoute('dashboard');
    },
    [runtime],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (runtime.useMocks || !runtime.supabaseClient) {
        return {
          error: 'Email sign-in is disabled in offline mock mode. Use Start offline session.',
        };
      }
      const { data, error } = await runtime.supabaseClient.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { error: sanitizeAuthError(error.message) };
      }
      if (data.user) {
        runtime.repository.setActiveUserId(data.user.id);
        await hydrateUser(data.user.id);
        setRoute('dashboard');
      }
      return { error: null };
    },
    [hydrateUser, runtime],
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string): Promise<AuthActionResult> => {
      if (runtime.useMocks || !runtime.supabaseClient) {
        return { error: 'Account creation is disabled in offline mock mode.' };
      }
      if (password.length < 8) {
        return { error: 'Use a password with at least 8 characters.' };
      }
      const { data, error } = await runtime.supabaseClient.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: displayName.trim() || 'Learner' },
        },
      });
      if (error) {
        return { error: sanitizeAuthError(error.message) };
      }
      if (data.session && data.user) {
        runtime.repository.setActiveUserId(data.user.id);
        await hydrateUser(data.user.id);
        setRoute('dashboard');
        return { error: null };
      }
      return {
        error: null,
        message: 'Check your email to confirm your account before signing in.',
      };
    },
    [hydrateUser, runtime],
  );

  const sendMagicLink = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      if (runtime.useMocks || !runtime.supabaseClient) {
        return { error: 'Magic links are disabled in offline mock mode.' };
      }
      const { error } = await runtime.supabaseClient.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        },
      });
      if (error) {
        return { error: sanitizeAuthError(error.message) };
      }
      return {
        error: null,
        message: 'Magic link sent. Check your inbox to open Cadence.',
      };
    },
    [runtime],
  );

  const signOut = useCallback(async () => {
    if (runtime.supabaseClient) {
      await runtime.supabaseClient.auth.signOut();
    }
    runtime.repository.setActiveUserId(null);
    setProfile(null);
    setSkills([]);
    setRoute('dashboard');
  }, [runtime]);

  const refreshSkills = useCallback(async () => {
    const activeId = profile?.id ?? runtime.repository.getActiveUserId();
    if (!activeId) return;
    await hydrateUser(activeId);
  }, [hydrateUser, profile?.id, runtime.repository]);

  const updateInterests = useCallback(
    async (interests: string[]) => {
      if (!profile) return;
      const updated = await runtime.repository.updateProfile(profile.id, { interests });
      setProfile(updated);
    },
    [profile, runtime.repository],
  );

  const getSkillLevel = useCallback(
    (skill: SkillType) => skills.find((row) => row.skill === skill),
    [skills],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      runtime,
      profile,
      skills,
      isOfflineMode: offline,
      isLoading,
      theme,
      route,
      practiceTab,
      setRoute,
      setPracticeTab,
      toggleTheme,
      signInDemo,
      signInWithEmail,
      signUpWithEmail,
      sendMagicLink,
      signOut,
      refreshSkills,
      updateInterests,
      getSkillLevel,
    }),
    [
      runtime,
      profile,
      skills,
      offline,
      isLoading,
      theme,
      route,
      practiceTab,
      toggleTheme,
      signInDemo,
      signInWithEmail,
      signUpWithEmail,
      sendMagicLink,
      signOut,
      refreshSkills,
      updateInterests,
      getSkillLevel,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
