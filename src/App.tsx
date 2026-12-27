import { LogOut } from 'lucide-react';
import { AuthScreen } from './components/auth/AuthScreen';
import { SkillDashboard } from './components/dashboard/SkillDashboard';
import { AppShell } from './components/layout/AppShell';
import { ListeningStudio } from './components/listening/ListeningStudio';
import { PlacementFlow } from './components/placement/PlacementFlow';
import { SpeakingThinkingStudio } from './components/practice/SpeakingThinkingStudio';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { WeaknessDrillQueue } from './components/weaknesses/WeaknessDrillQueue';
import { WritingStudio } from './components/writing/WritingStudio';
import { AppProvider, useApp } from './state/AppContext';

function ProfileView() {
  const { profile, signOut, isOfflineMode } = useApp();
  return (
    <div className="space-y-6 max-w-xl surface-enter">
      <header className="space-y-1">
        <h1 className="text-[1.75rem] font-semibold tracking-[-0.025em]">Learner profile</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Manage your display name, transfer languages, and prompt interests.
        </p>
      </header>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{profile?.displayName ?? 'Learner'}</CardTitle>
            <Badge variant={isOfflineMode ? 'outline' : 'accent'}>
              {isOfflineMode ? 'Offline demo' : 'Connected'}
            </Badge>
          </div>
          <CardDescription>
            {isOfflineMode
              ? 'Running locally with offline mock adapters.'
              : 'Synced with your private Cadence account.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 text-sm">
            <div className="surface-inset p-3.5">
              <dt className="text-xs text-[var(--ink-tertiary)]">Native / transfer languages</dt>
              <dd className="font-medium capitalize mt-1">{profile?.nativeLanguages.join(', ')}</dd>
            </div>
            <div className="surface-inset p-3.5">
              <dt className="text-xs text-[var(--ink-tertiary)]">Active interests</dt>
              <dd className="flex flex-wrap gap-1.5 mt-2">
                {(profile?.interests ?? []).map((topic) => (
                  <Badge key={topic} variant="secondary" className="capitalize">
                    {topic}
                  </Badge>
                ))}
              </dd>
            </div>
          </dl>
          <Button variant="secondary" onClick={() => void signOut()}>
            <LogOut size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function AppContent() {
  const { profile, isLoading, route, practiceTab } = useApp();

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center text-sm bg-[var(--bg-canvas)] text-[var(--ink-secondary)]">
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
          <ListeningStudio />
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
