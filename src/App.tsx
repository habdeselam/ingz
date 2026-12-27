import { LogOut } from 'lucide-react';
import { AuthScreen } from './components/auth/AuthScreen';
import { SkillDashboard } from './components/dashboard/SkillDashboard';
import { AppShell } from './components/layout/AppShell';
import { PlacementFlow } from './components/placement/PlacementFlow';
import { SpeakingThinkingStudio } from './components/practice/SpeakingThinkingStudio';
import { WeaknessDrillQueue } from './components/weaknesses/WeaknessDrillQueue';
import { WritingStudio } from './components/writing/WritingStudio';
import { AppProvider, useApp } from './state/AppContext';

function StudioPlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <section className="surface-card p-6 space-y-2">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm max-w-[60ch]" style={{ color: 'var(--ink-secondary)' }}>
        {description}
      </p>
    </section>
  );
}

function ProfileView() {
  const { profile, signOut, isOfflineMode } = useApp();
  return (
    <section className="surface-card p-6 space-y-5 max-w-xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Learner profile</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--ink-secondary)' }}>
          {isOfflineMode
            ? 'Running locally with offline mock adapters.'
            : 'Connected to Supabase Auth and Postgres.'}
        </p>
      </div>
      <dl className="grid gap-3 text-sm">
        <div className="surface-inset p-3">
          <dt className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Display name
          </dt>
          <dd className="font-medium mt-0.5">{profile?.displayName}</dd>
        </div>
        <div className="surface-inset p-3">
          <dt className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Native / transfer languages
          </dt>
          <dd className="font-medium capitalize mt-0.5">
            {profile?.nativeLanguages.join(', ')}
          </dd>
        </div>
        <div className="surface-inset p-3">
          <dt className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
            Active interests
          </dt>
          <dd className="font-medium capitalize mt-0.5">{profile?.interests.join(', ')}</dd>
        </div>
      </dl>
      <button type="button" onClick={() => void signOut()} className="btn-secondary">
        <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
        <span>Sign out</span>
      </button>
    </section>
  );
}

function AppContent() {
  const { profile, isLoading, route, practiceTab } = useApp();

  if (isLoading) {
    return (
      <div
        className="min-h-[100dvh] flex items-center justify-center text-sm"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-secondary)' }}
      >
        Loading Cadence...
      </div>
    );
  }

  if (!profile) {
    return <AuthScreen />;
  }

  return (
    <AppShell>
      {route === 'dashboard' ? <SkillDashboard /> : null}
      {route === 'placement' ? <PlacementFlow /> : null}
      {route === 'practice' ? (
        practiceTab === 'speaking' || practiceTab === 'thinking' ? (
          <SpeakingThinkingStudio initialMode={practiceTab} />
        ) : practiceTab === 'writing' ? (
          <WritingStudio />
        ) : (
          <StudioPlaceholder
            title="Listening studio"
            description="YouTube subtitle-free listening studio unlocks in Sprint 5."
          />
        )
      ) : null}
      {route === 'weaknesses' ? <WeaknessDrillQueue /> : null}
      {route === 'profile' ? <ProfileView /> : null}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
