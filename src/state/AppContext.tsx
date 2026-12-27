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
import { getSupabaseClient, isOfflineMockMode } from '../lib/supabase';
import { mockDb } from '../lib/mockDb';

export type AppRoute = 'dashboard' | 'practice' | 'weaknesses' | 'profile' | 'placement';
export type PracticeTab = 'listening' | 'speaking' | 'thinking' | 'writing';

interface AppContextValue {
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
  signInWithEmail: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshSkills: () => void;
  updateInterests: (interests: string[]) => void;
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

export function AppProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [skills, setSkills] = useState<SkillLevel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [practiceTab, setPracticeTab] = useState<PracticeTab>('speaking');
  const offline = isOfflineMockMode();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors.
    }
  }, [theme]);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const activeUserId = mockDb.getActiveUserId();
      if (activeUserId) {
        const storedProfile = mockDb.getProfile(activeUserId);
        if (storedProfile && active) {
          setProfile(storedProfile);
          setSkills(mockDb.getSkillLevels(activeUserId));
          setIsLoading(false);
          return;
        }
      }

      const supabase = getSupabaseClient();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user && active) {
          const user = data.session.user;
          const ensured = mockDb.ensureDemoUser(
            (user.user_metadata?.display_name as string | undefined) || user.email || 'Learner',
          );
          setProfile(ensured.profile);
          setSkills(ensured.skills);
        }
      }

      if (active) setIsLoading(false);
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      if (profile) {
        const updated = mockDb.updateProfile(profile.id, { preferredTheme: next });
        if (updated) setProfile(updated);
      }
      return next;
    });
  }, [profile]);

  const signInDemo = useCallback((displayName: string, interests: string[]) => {
    const cleanName = displayName.trim() || 'Learner';
    const cleanInterests =
      interests.length > 0 ? interests : ['technology', 'design', 'career', 'psychology'];
    const { profile: demoProfile, skills: demoSkills } = mockDb.ensureDemoUser(
      cleanName,
      cleanInterests,
    );
    const updated = mockDb.updateProfile(demoProfile.id, {
      displayName: cleanName,
      interests: cleanInterests,
    });
    setProfile(updated ?? demoProfile);
    setSkills(demoSkills);
    setRoute('dashboard');
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        signInDemo(email.split('@')[0] || 'Learner', ['technology', 'design', 'career']);
        return { error: null };
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        return { error: error.message };
      }
      const ensured = mockDb.ensureDemoUser(email.split('@')[0] || 'Learner');
      setProfile(ensured.profile);
      setSkills(ensured.skills);
      setRoute('dashboard');
      return { error: null };
    },
    [signInDemo],
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    mockDb.setActiveUserId(null);
    setProfile(null);
    setSkills([]);
    setRoute('dashboard');
  }, []);

  const refreshSkills = useCallback(() => {
    const activeId = profile?.id ?? mockDb.getActiveUserId();
    if (!activeId) return;
    const latestProfile = mockDb.getProfile(activeId);
    if (latestProfile) setProfile(latestProfile);
    setSkills(mockDb.getSkillLevels(activeId));
  }, [profile?.id]);

  const updateInterests = useCallback(
    (interests: string[]) => {
      if (!profile) return;
      const updated = mockDb.updateProfile(profile.id, { interests });
      if (updated) setProfile(updated);
    },
    [profile],
  );

  const getSkillLevel = useCallback(
    (skill: SkillType) => skills.find((row) => row.skill === skill),
    [skills],
  );

  const value = useMemo<AppContextValue>(
    () => ({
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
      signOut,
      refreshSkills,
      updateInterests,
      getSkillLevel,
    }),
    [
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
