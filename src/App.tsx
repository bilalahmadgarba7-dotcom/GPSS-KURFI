import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ArrowLeft, Shield } from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { PublicWebsite } from './components/PublicWebsite.tsx';
import { PortalShell } from './components/PortalShell.tsx';
import { SchoolCrest } from './components/SchoolCrest.tsx';
import { DashboardView } from './components/portal/DashboardView.tsx';
import { StudentsView } from './components/portal/StudentsView.tsx';
import { PromotionView } from './components/portal/PromotionView.tsx';
import { StaffView } from './components/portal/StaffView.tsx';
import { ResultsView } from './components/portal/ResultsView.tsx';
import { AttendanceView } from './components/portal/AttendanceView.tsx';
import { FinanceView } from './components/portal/FinanceView.tsx';
import { OperationsView } from './components/portal/OperationsView.tsx';
import { AdminSettingsView } from './components/portal/AdminSettingsView.tsx';
import { ParentStudentView } from './components/portal/ParentStudentView.tsx';
import type { CurrentUserState, PortalTab } from './types.ts';

type Screen = 'website' | 'signin' | 'portal';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userState, setUserState] = useState<CurrentUserState | null>(null);
  const [screen, setScreen] = useState<Screen>('website');
  const [activeTab, setActiveTab] = useState<PortalTab>('dashboard');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const fetchProfile = useCallback(async () => {
    setLoadingProfile(true);
    setAuthError(null);
    try {
      const res = await authFetch('/api/me');
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Could not load your school account.');
      }
      const data: CurrentUserState = await res.json();
      setUserState(data);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to verify account.');
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        await fetchProfile();
      } else {
        setUserState(null);
      }
    });
    return () => unsubscribe();
  }, [fetchProfile]);

  async function handleGoogleSignIn() {
    setAuthError(null);
    try {
      await signInWithGoogle();
      setScreen('portal');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled.';
      setAuthError(msg);
    }
  }

  async function handleSignOut() {
    await logOut();
    setUserState(null);
    setActiveTab('dashboard');
    setScreen('website');
  }

  if (screen === 'signin') {
    return (
      <div className="min-h-screen bg-[#071731] flex items-center justify-center p-5">
        <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 p-8 space-y-6">
          <div className="flex flex-col items-center text-center">
            <SchoolCrest size="lg" />
            <h1 className="mt-4 font-serif text-2xl font-semibold text-[#0B2347]">
              GPSS Kurfi Portal
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Government Pilot Secondary School Kurfi, Katsina State
            </p>
          </div>

          {authError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-900">
              {authError}
            </div>
          )}

          <div className="space-y-3">
            <button
              onClick={handleGoogleSignIn}
              className="w-full py-3 px-4 rounded-md bg-[#0B2347] text-white text-sm font-semibold hover:bg-[#123363] transition-colors cursor-pointer"
            >
              Sign in with Google Account
            </button>
            <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-[#9E7823] shrink-0 mt-0.5" />
              <p>
                Access is protected by role-based permissions. The first verified account
                initializes as Super Admin. Staff, students, and parents are automatically
                linked to their school records.
              </p>
            </div>
          </div>

          <button
            onClick={() => setScreen('website')}
            className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0B2347] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Public Website
          </button>
        </div>
      </div>
    );
  }

  if (screen === 'portal' && firebaseUser) {
    if (loadingProfile || !userState) {
      return (
        <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
          <div className="text-center space-y-3">
            <SchoolCrest size="md" className="mx-auto" />
            <p className="text-sm text-slate-600">
              {authError || 'Loading your GPSS Kurfi portal...'}
            </p>
            {authError && (
              <div className="flex justify-center gap-3 pt-2">
                <button
                  onClick={fetchProfile}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer"
                >
                  Retry
                </button>
                <button
                  onClick={handleSignOut}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-md cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <PortalShell
        userState={userState}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onBackToWebsite={() => setScreen('website')}
        onSignOut={handleSignOut}
      >
        {activeTab === 'dashboard' && (
          <DashboardView userState={userState} onNavigate={setActiveTab} />
        )}
        {activeTab === 'my-portal' && (
          <ParentStudentView
            userState={userState}
            onNavigate={setActiveTab}
            onRefreshProfile={fetchProfile}
          />
        )}
        {activeTab === 'students' && <StudentsView userState={userState} />}
        {activeTab === 'alumni' && <StudentsView userState={userState} alumniOnly />}
        {activeTab === 'promotion' && <PromotionView userState={userState} />}
        {activeTab === 'staff' && <StaffView userState={userState} />}
        {activeTab === 'results' && <ResultsView userState={userState} />}
        {activeTab === 'attendance' && <AttendanceView userState={userState} />}
        {activeTab === 'finance' && <FinanceView userState={userState} />}
        {(activeTab === 'admissions' ||
          activeTab === 'timetable' ||
          activeTab === 'library' ||
          activeTab === 'discipline' ||
          activeTab === 'inventory' ||
          activeTab === 'announcements' ||
          activeTab === 'documents') && (
          <OperationsView mode={activeTab} userState={userState} />
        )}
        {activeTab === 'settings' && (
          <AdminSettingsView userState={userState} onRefreshProfile={fetchProfile} />
        )}
      </PortalShell>
    );
  }

  return (
    <PublicWebsite
      isAuthenticated={authReady && Boolean(firebaseUser)}
      onOpenPortal={() => setScreen('portal')}
      onSignIn={() => setScreen('signin')}
    />
  );
}
