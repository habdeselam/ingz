export type AppRoute = 'dashboard' | 'practice' | 'weaknesses' | 'profile' | 'placement';
export type PracticeTab = 'listening' | 'speaking' | 'thinking' | 'writing';
export type PlacementStepIndex = 0 | 1 | 2 | 3 | 4;

export interface AppLocation {
  route: AppRoute;
  practiceTab: PracticeTab;
}

const VALID_PRACTICE_TABS: readonly PracticeTab[] = [
  'listening',
  'speaking',
  'thinking',
  'writing',
];

const STUDIO_TITLES: Record<PracticeTab, string> = {
  listening: 'ingz — Listening Studio',
  speaking: 'ingz — Speaking Studio',
  thinking: 'ingz — Thinking Studio',
  writing: 'ingz — Writing Studio',
};

const PLACEMENT_STEP_SLUGS: Record<PlacementStepIndex, string> = {
  0: '',
  1: 'speaking',
  2: 'thinking',
  3: 'writing',
  4: 'results',
};

function isPracticeTab(value: string): value is PracticeTab {
  return (VALID_PRACTICE_TABS as readonly string[]).includes(value);
}

/**
 * Parses a browser pathname into the matching ingz route and active practice tab.
 */
export function parseAppLocation(
  pathname: string,
  fallbackTab: PracticeTab = 'speaking',
): AppLocation {
  const trimmed = pathname.trim().toLowerCase();
  const normalized = trimmed.length > 1 ? trimmed.replace(/\/+$/, '') : trimmed || '/';

  if (normalized === '/' || normalized === '/dashboard') {
    return { route: 'dashboard', practiceTab: fallbackTab };
  }

  if (normalized === '/practice') {
    return { route: 'practice', practiceTab: fallbackTab };
  }

  if (normalized.startsWith('/practice/')) {
    const tabCandidate = normalized.slice('/practice/'.length);
    if (isPracticeTab(tabCandidate)) {
      return { route: 'practice', practiceTab: tabCandidate };
    }
    return { route: 'dashboard', practiceTab: fallbackTab };
  }

  if (normalized === '/weaknesses') {
    return { route: 'weaknesses', practiceTab: fallbackTab };
  }

  if (normalized === '/profile') {
    return { route: 'profile', practiceTab: fallbackTab };
  }

  if (normalized === '/placement') {
    return { route: 'placement', practiceTab: fallbackTab };
  }

  return { route: 'dashboard', practiceTab: fallbackTab };
}

/**
 * Builds the canonical clean pathname for an ingz route and practice tab.
 */
export function buildAppPath(route: AppRoute, practiceTab: PracticeTab): string {
  switch (route) {
    case 'dashboard':
      return '/';
    case 'practice':
      return `/practice/${practiceTab}`;
    case 'weaknesses':
      return '/weaknesses';
    case 'profile':
      return '/profile';
    case 'placement':
      return '/placement';
  }
}

/**
 * Returns the browser tab title for the active ingz view.
 */
export function getDocumentTitle(
  isAuthenticated: boolean,
  route: AppRoute,
  practiceTab: PracticeTab,
): string {
  if (!isAuthenticated) {
    return 'ingz — AI English Output Coach';
  }

  switch (route) {
    case 'dashboard':
      return 'ingz — Dashboard';
    case 'practice':
      return STUDIO_TITLES[practiceTab];
    case 'weaknesses':
      return 'ingz — Weaknesses';
    case 'profile':
      return 'ingz — Profile';
    case 'placement':
      return 'ingz — Placement';
  }
}

/**
 * Detects Supabase Auth callback fragments so routing logic never strips live OAuth/magic-link hashes.
 */
export function isSupabaseAuthHash(hash: string): boolean {
  return /(?:^|[#&])(access_token|refresh_token|provider_token|error|error_code|type)=/i.test(hash);
}

/**
 * Parses the `?step=` query parameter on `/placement` into a placement stage index (0-4).
 */
export function parsePlacementStep(search: string): PlacementStepIndex {
  const step = new URLSearchParams(search).get('step')?.toLowerCase();
  if (step === 'speaking') return 1;
  if (step === 'thinking') return 2;
  if (step === 'writing') return 3;
  if (step === 'results') return 4;
  return 0;
}

/**
 * Builds the URL path (with optional `?step=`) for a placement diagnostic stage.
 */
export function buildPlacementStepPath(stage: PlacementStepIndex): string {
  const slug = PLACEMENT_STEP_SLUGS[stage];
  return slug ? `/placement?step=${slug}` : '/placement';
}
