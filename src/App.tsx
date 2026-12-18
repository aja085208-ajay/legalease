import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  MessageSquare,
  ShieldCheck,
  LogOut,
  LogIn,
  Lock,
  FileCheck2,
} from 'lucide-react';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './firebase';
import {
  ensureUserProfile,
  listEligibilityAssessments,
  listSecuredDocuments,
} from './services/vaultService';
import { DashboardView } from './components/DashboardView';
import { ChatbotInterface } from './components/ChatbotInterface';
import { DocumentVaultInterface } from './components/DocumentVaultInterface';
import type {
  ApplicantProfile,
  SavedAssessmentRecord,
  SecuredDocRecord,
} from './types';

type ActiveView = 'dashboard' | 'chatbot' | 'vault';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<ApplicantProfile>({
    applicantMode: 'citizen',
    state: 'Karnataka — Bengaluru',
    businessType: 'Citizen Services / Student / Café',
    premisesType: 'rented',
    annualTurnoverLakhs: 18,
    employeeCount: 6,
    annualFamilyIncomeLakhs: 2.0,
    educationLevel: 'ug_pg',
    busPassCategory: 'student',
    complaintCategory: 'public_service',
  });

  const [activePermitId, setActivePermitId] = useState<string>('karnataka-ssp-scholarship');
  const [securedDocs, setSecuredDocs] = useState<SecuredDocRecord[]>([]);
  const [assessments, setAssessments] = useState<SavedAssessmentRecord[]>([]);
  const [queuedChatPrompt, setQueuedChatPrompt] = useState<string | null>(null);

  useEffect(() => {
    void testFirestoreConnection();
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      return;
    }
    let cancelled = false;
    async function loadUserVault(currentUser: User) {
      try {
        await ensureUserProfile(currentUser, profile.state);
        const [docs, asmts] = await Promise.all([
          listSecuredDocuments(currentUser.uid),
          listEligibilityAssessments(currentUser.uid),
        ]);
        if (!cancelled) {
          setSecuredDocs(docs);
          setAssessments(asmts);
        }
      } catch (err) {
        console.error('Failed to load user vault:', err);
      }
    }
    void loadUserVault(user);
    return () => {
      cancelled = true;
    };
  }, [authReady, user, profile.state]);

  async function handleSignIn() {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not authorized for Google Sign-In. When running in VS Code, open http://localhost:3000 (or add this hostname under Firebase Console > Authentication > Settings > Authorized domains). You can still seal and verify documents locally without signing in.'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Sign-in popup was blocked by the browser. Allow popups for this site and try again.'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Google sign-in was cancelled before completion.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError(
          'Network error while contacting Google Sign-In. Check your internet connection and try again.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    }
  }

  async function handleSignOut() {
    setAuthError(null);
    try {
      await signOutUser();
      setSecuredDocs([]);
      setAssessments([]);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  }

  function handleEnterVault(permitId?: string) {
    if (permitId) {
      setActivePermitId(permitId);
    }
    setActiveView('vault');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleEnterChatbot(prompt?: string, permitId?: string) {
    if (permitId) {
      setActivePermitId(permitId);
    }
    if (prompt) {
      setQueuedChatPrompt(prompt);
    }
    setActiveView('chatbot');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            LegalEase
          </a>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#dashboard"
              onClick={(e) => {
                e.preventDefault();
                setActiveView('dashboard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'dashboard' ? 'text-slate-900 underline' : ''
              }`}
            >
              Dashboard
            </a>
            <a
              href="#chatbot"
              onClick={(e) => {
                e.preventDefault();
                setActiveView('chatbot');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'chatbot' ? 'text-slate-900 underline' : ''
              }`}
            >
              AI Chatbot
            </a>
            <a
              href="#vault"
              onClick={(e) => {
                e.preventDefault();
                setActiveView('vault');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'vault' ? 'text-slate-900 underline' : ''
              }`}
            >
              Document Vault
            </a>
            <a
              href="#security"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Security Model
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[140px] truncate">{user.displayName || user.email}</span>
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 space-y-10">
        {authError && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800"
          >
            {authError}
          </div>
        )}

        {/* Workspace Header & 3-Way Switcher (Dashboard -> Main Interfaces) */}
        <section id="workspace" className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-slate-500">
                Scholarships · Bus Pass · Aadhaar &amp; PAN · Complaint Registration · Business Permits
              </p>
              <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
                {activeView === 'dashboard'
                  ? 'LegalEase Citizen & Permit Dashboard'
                  : activeView === 'chatbot'
                    ? 'AI Citizen Services & Permit Chatbot'
                    : 'Secure Document Verification & Eligibility Vault'}
              </h1>
              <p className="mt-2.5 text-[15px] text-slate-600 leading-relaxed">
                {activeView === 'dashboard'
                  ? 'Select a service module below or enter the AI Chatbot or Document Verification Vault to check eligibility and secure your documents.'
                  : activeView === 'chatbot'
                    ? 'Ask questions about scholarships, bus pass applications, Aadhaar & PAN creation, complaint registration, or Karnataka business permits.'
                    : 'Upload documents to seal them locally with AES-256-GCM, mask sensitive PII, verify authenticity, and check missing requirements.'}
              </p>
            </div>

            {/* Segmented Switcher: Dashboard | AI Chatbot | Document Verification */}
            <div
              role="tablist"
              aria-label="LegalEase Workspace Views"
              className="inline-flex flex-wrap items-center gap-1 p-1.5 bg-slate-200/70 border border-slate-200 rounded-xl self-start lg:self-auto shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'dashboard'}
                onClick={() => setActiveView('dashboard')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'dashboard'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Dashboard</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'chatbot'}
                onClick={() => setActiveView('chatbot')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'chatbot'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>AI Chatbot</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'vault'}
                onClick={() => setActiveView('vault')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'vault'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Document Verification</span>
              </button>
            </div>
          </div>

          {activeView === 'dashboard' && (
            <DashboardView
              profile={profile}
              securedDocs={securedDocs}
              assessments={assessments}
              onEnterChatbot={handleEnterChatbot}
              onEnterVault={handleEnterVault}
            />
          )}

          {activeView === 'chatbot' && (
            <ChatbotInterface
              profile={profile}
              onUpdateProfile={setProfile}
              activePermitId={activePermitId}
              onSelectPermit={setActivePermitId}
              onSwitchToVault={handleEnterVault}
              securedDocs={securedDocs}
              initialPrompt={queuedChatPrompt}
              onConsumeInitialPrompt={() => setQueuedChatPrompt(null)}
            />
          )}

          {activeView === 'vault' && (
            <DocumentVaultInterface
              user={user}
              onSignIn={handleSignIn}
              profile={profile}
              onUpdateProfile={setProfile}
              activePermitId={activePermitId}
              onSelectPermit={setActivePermitId}
              securedDocs={securedDocs}
              onDocsChange={setSecuredDocs}
              assessments={assessments}
              onAssessmentsChange={setAssessments}
              onAskChatbot={(prompt) => handleEnterChatbot(prompt)}
            />
          )}
        </section>

        {/* Document Security Protocol */}
        <section id="security" className="pt-8 border-t border-slate-200">
          <div className="bg-white border border-slate-200 rounded-xl p-8">
            <div className="max-w-2xl">
              <h2 className="text-xl font-bold text-slate-900">
                Document Security &amp; Privacy Architecture
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                LegalEase protects sensitive citizen and business documents through client-side cryptography, automated PII redaction, and strict owner-only database rules.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-slate-200">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  SHA-256 Integrity Seal
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Every uploaded file is fingerprinted locally in the browser using Web Crypto SHA-256 so any future tamper check proves document authenticity.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Lock className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  AES-256-GCM Envelope Encryption
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Documents are sealed locally with a 256-bit AES-GCM key and unique 96-bit initialization vector, allowing encrypted envelope download without exposing plaintext files in the database.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <FileCheck2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  PII Minimization &amp; Owner Isolation
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Aadhaar, PAN, and bank digits are redacted before saving verification metadata, and Firestore rules enforce verified owner-only access on every record.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            LegalEase — Citizen Services, Permit Guidance &amp; Encrypted Document Verification
          </span>
          <span>
            Final approvals and issuances remain with the respective statutory authorities.
          </span>
        </div>
      </footer>
    </div>
  );
}
