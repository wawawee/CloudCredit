import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bookmark,
  BookmarkCheck,
  Compass,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  Mic,
  Moon,
  Radar,
  SearchCode,
  Sun,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type {
  ChatMessageItem,
  DealRecord,
  EmailAlertDelivery,
  EmailAlertSettings,
  SavedResearchReport,
  SemanticMatchResult,
  UserBookmarkRecord,
  UserClaimRecord,
  UserProfile,
} from './types/deals.ts';
import { buildBundledFallbackDeals } from './utils/bundledDeals.ts';
import { CatalogView } from './components/CatalogView.tsx';
import { FavoritesView } from './components/FavoritesView.tsx';
import { DealInspectorDrawer } from './components/DealInspectorDrawer.tsx';
import { AddDealModal } from './components/AddDealModal.tsx';
import { PortfolioView } from './components/PortfolioView.tsx';
import { DeepResearchView } from './components/DeepResearchView.tsx';
import { AdvisorView } from './components/AdvisorView.tsx';
import { AudioTranscribeView } from './components/AudioTranscribeView.tsx';

type NavTab = 'catalog' | 'favorites' | 'portfolio' | 'research' | 'advisor' | 'audio';

const BOOKMARKS_STORAGE_KEY = 'devdeal_radar_bookmarks_v1';

function loadLocalBookmarks(): UserBookmarkRecord[] {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is UserBookmarkRecord =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.dealId === 'number' &&
        Number.isInteger(item.dealId),
    );
  } catch {
    return [];
  }
}

function saveLocalBookmarks(items: UserBookmarkRecord[]): void {
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

const DEFAULT_PROFILE: UserProfile = {
  entityType: 'swedish_ab',
  fundingStage: 'bootstrapped',
  euSwedenOnly: true,
  hasCorporateCard: true,
  excludeDataTraining: false,
  onlyNoCreditCard: false,
};

const NAV_ITEMS: Array<{ id: NavTab; label: string; breadcrumb: string; icon: typeof Compass }> = [
  { id: 'catalog', label: 'Översikt & Katalog', breadcrumb: 'Katalog', icon: Compass },
  { id: 'favorites', label: 'Favoriter', breadcrumb: 'Favoriter', icon: Bookmark },
  { id: 'portfolio', label: 'Mina Krediter', breadcrumb: 'Mina Krediter', icon: BookmarkCheck },
  { id: 'research', label: 'Djupanalys', breadcrumb: 'Djupanalys', icon: SearchCode },
  { id: 'advisor', label: 'Rådgivare & Sök', breadcrumb: 'Rådgivare', icon: MessageSquareText },
  { id: 'audio', label: 'Röst & Ljud', breadcrumb: 'Röst & Ljud', icon: Mic },
];

const THEME_STORAGE_KEY = 'devdeal_radar_theme';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('catalog');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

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
      // ignore storage quota errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Firebase Auth user
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Core PostgreSQL data
  const [deals, setDeals] = useState<DealRecord[]>([]);
  const [dealsLoading, setDealsLoading] = useState(true);
  const [dealsError, setDealsError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [claims, setClaims] = useState<UserClaimRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<UserBookmarkRecord[]>(() => loadLocalBookmarks());
  const [savedReports, setSavedReports] = useState<SavedResearchReport[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [alertSettings, setAlertSettings] = useState<EmailAlertSettings | null>(null);
  const [alertDeliveries, setAlertDeliveries] = useState<EmailAlertDelivery[]>([]);

  // Inspector & modals
  const [selectedDeal, setSelectedDeal] = useState<DealRecord | null>(null);
  const [addDealOpen, setAddDealOpen] = useState(false);
  const [addDealInitialText, setAddDealInitialText] = useState('');
  const [addDealSourceLabel, setAddDealSourceLabel] = useState('Manuell inmatning');
  const [preselectedClaimDeal, setPreselectedClaimDeal] = useState<DealRecord | null>(null);

  const handleOpenImportModal = useCallback((rawText: string, sourceHint: string) => {
    setAddDealInitialText(rawText);
    setAddDealSourceLabel(sourceHint);
    setAddDealOpen(true);
  }, []);

  // Semantic search state (shared so Audio view can trigger Catalog match seamlessly)
  const [semanticResults, setSemanticResults] = useState<SemanticMatchResult[] | null>(null);
  const [semanticQueryLabel, setSemanticQueryLabel] = useState('');
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [semanticError, setSemanticError] = useState<string | null>(null);

  // Load deals catalog on boot (with resilient bundled fallback so published deployments never show 0 hits)
  useEffect(() => {
    let active = true;
    const fetchDeals = async () => {
      setDealsLoading(true);
      setDealsError(null);
      try {
        const res = await fetch('/api/deals');
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('Kunde inte hämta katalogen från servern.');
        }
        const data = await res.json();
        const serverDeals: DealRecord[] = Array.isArray(data.deals) ? data.deals : [];
        if (active) {
          setDeals(serverDeals.length > 0 ? serverDeals : buildBundledFallbackDeals());
        }
      } catch (err) {
        console.warn('Falling back to bundled curated catalog:', err);
        if (active) {
          setDeals(buildBundledFallbackDeals());
          setDealsError(null);
        }
      } finally {
        if (active) setDealsLoading(false);
      }
    };
    void fetchDeals();
    return () => {
      active = false;
    };
  }, []);

  // Listen for Firebase Auth state and sync Cloud SQL user data
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setClaims([]);
        setSavedReports([]);
        setAlertSettings(null);
        setAlertDeliveries([]);
        setBookmarks(loadLocalBookmarks());
        return;
      }
      try {
        const [profileRes, claimsRes, bookmarksRes, reportsRes, chatRes, alertsRes] =
          await Promise.all([
            authFetch('/api/profile'),
            authFetch('/api/claims'),
            authFetch('/api/bookmarks'),
            authFetch('/api/research/saved'),
            authFetch('/api/chat/history'),
            authFetch('/api/alerts/settings'),
          ]);
        if (profileRes.ok) {
          const d = await profileRes.json();
          if (d.profile) setProfile(d.profile);
        }
        if (claimsRes.ok) {
          const d = await claimsRes.json();
          setClaims(d.claims ?? []);
        }
        if (bookmarksRes.ok) {
          const d = await bookmarksRes.json();
          const serverBookmarks: UserBookmarkRecord[] = d.bookmarks ?? [];
          const localOnly = loadLocalBookmarks().filter(
            (lb) => !serverBookmarks.some((sb) => sb.dealId === lb.dealId),
          );
          if (localOnly.length > 0) {
            await Promise.all(
              localOnly.map((lb) =>
                authFetch(`/api/bookmarks/${lb.dealId}`, {
                  method: 'PUT',
                  body: JSON.stringify({
                    personalExpiryDate: lb.personalExpiryDate,
                    notes: lb.notes,
                  }),
                }).catch(() => undefined),
              ),
            );
          }
          const merged = [...localOnly, ...serverBookmarks];
          setBookmarks(merged);
          saveLocalBookmarks(merged);
        }
        if (reportsRes.ok) {
          const d = await reportsRes.json();
          setSavedReports(d.reports ?? []);
        }
        if (chatRes.ok) {
          const d = await chatRes.json();
          if (Array.isArray(d.messages) && d.messages.length > 0) {
            setChatMessages(d.messages);
          }
        }
        if (alertsRes.ok) {
          const d = await alertsRes.json();
          if (d.settings) setAlertSettings(d.settings);
          if (Array.isArray(d.deliveries)) setAlertDeliveries(d.deliveries);
        }
      } catch (err) {
        console.error('Failed to sync signed-in user state:', err);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Inloggningen avbröts.');
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    try {
      await logOut();
    } catch {
      // ignore sign-out error
    }
  };

  const handleProfileChange = useCallback(
    (next: UserProfile) => {
      setProfile(next);
      if (auth.currentUser) {
        void authFetch('/api/profile', {
          method: 'PUT',
          body: JSON.stringify({ profile: next }),
        }).catch(() => {
          // non-blocking profile sync
        });
      }
    },
    [],
  );

  const handleToggleBookmark = useCallback((dealId: number) => {
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.dealId === dealId);
      let next: UserBookmarkRecord[];
      if (exists) {
        next = prev.filter((b) => b.dealId !== dealId);
        if (auth.currentUser) {
          void authFetch(`/api/bookmarks/${dealId}`, { method: 'DELETE' }).catch(() => undefined);
        }
      } else {
        const created: UserBookmarkRecord = {
          dealId,
          personalExpiryDate: null,
          notes: null,
          createdAt: new Date().toISOString(),
        };
        next = [created, ...prev];
        if (auth.currentUser) {
          void authFetch(`/api/bookmarks/${dealId}`, {
            method: 'PUT',
            body: JSON.stringify({ personalExpiryDate: null, notes: null }),
          }).catch(() => undefined);
        }
      }
      saveLocalBookmarks(next);
      return next;
    });
  }, []);

  const handleUpdateBookmark = useCallback(
    (dealId: number, patch: { personalExpiryDate: string | null; notes: string | null }) => {
      setBookmarks((prev) => {
        const next = prev.map((b) =>
          b.dealId === dealId
            ? { ...b, personalExpiryDate: patch.personalExpiryDate, notes: patch.notes }
            : b,
        );
        saveLocalBookmarks(next);
        return next;
      });
      if (auth.currentUser) {
        void authFetch(`/api/bookmarks/${dealId}`, {
          method: 'PUT',
          body: JSON.stringify(patch),
        }).catch(() => undefined);
      }
    },
    [],
  );

  const handleRunSemanticSearch = useCallback(
    async (query: string, media?: { data: string; mimeType: string; name: string }) => {
      setSemanticLoading(true);
      setSemanticError(null);
      try {
        const res = await fetch('/api/search/semantic', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query,
            ...(media ? { media: { data: media.data, mimeType: media.mimeType } } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Semantisk matchning misslyckades.');
        }
        setSemanticResults(data.matches ?? []);
        setSemanticQueryLabel(query || media?.name || 'Bifogad fil');
      } catch (err) {
        setSemanticError(err instanceof Error ? err.message : 'Kunde inte köra AI-matchning.');
      } finally {
        setSemanticLoading(false);
      }
    },
    [],
  );

  const handleDealVerified = useCallback((dealId: number, verifiedAt: string) => {
    setDeals((prev) =>
      prev.map((d) => (d.id === dealId ? { ...d, lastVerifiedAt: verifiedAt } : d)),
    );
    setSelectedDeal((prev) =>
      prev && prev.id === dealId ? { ...prev, lastVerifiedAt: verifiedAt } : prev,
    );
  }, []);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const renderSidebarLinks = (onAfterClick?: () => void) => (
    <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Huvudmeny">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              onAfterClick?.();
            }}
            aria-current={isActive ? 'page' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors duration-100 whitespace-nowrap shrink-0 border ${
              isActive
                ? 'bg-sky-50 dark:bg-sky-500/[0.12] text-[#0369A1] dark:text-sky-300 border-sky-200/70 dark:border-sky-400/20 font-semibold dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                : 'border-transparent text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-100 dark:hover:bg-white/[0.04] hover:text-slate-950 dark:hover:text-slate-100'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="flex-1 text-left">{item.label}</span>
            {item.id === 'favorites' && bookmarks.length > 0 && (
              <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-sky-300/80">
                {bookmarks.length}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-radar-canvas text-[#0F172A] dark:text-slate-100 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-[#090D16]/90 dark:backdrop-blur-xl border-r border-slate-200 dark:border-white/[0.08] z-30">
        <div className="h-16 px-4 flex items-center gap-2.5 border-b border-slate-200 dark:border-white/[0.08] shrink-0">
          <Radar className="w-5 h-5 text-[#0369A1] dark:text-sky-400 shrink-0" />
          <span className="font-display text-[13px] leading-[1.15] font-bold tracking-wider uppercase text-slate-950 dark:text-white">
            PEACE LOVE &amp;
            <span className="block text-[#0369A1] dark:text-sky-400">CLOUD CREDIT</span>
          </span>
        </div>

        {renderSidebarLinks()}

        <div className="p-4 border-t border-slate-200 dark:border-white/[0.08] text-xs text-slate-500 dark:text-slate-400 space-y-3">
          <div className="space-y-1">
            <p className="font-medium text-slate-700 dark:text-slate-200">Aktiv profil</p>
            <p>
              {profile.entityType === 'swedish_ab'
                ? 'Svenskt AB'
                : profile.entityType === 'student'
                  ? 'Student'
                  : 'Soloutvecklare'}{' '}
              ·{' '}
              {profile.fundingStage === 'bootstrapped'
                ? 'Utan VC'
                : profile.fundingStage === 'pre_seed'
                  ? 'Pre-seed'
                  : 'Inkl. VC'}
            </p>
          </div>
          <div className="pt-2.5 border-t border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between">
            <span className="font-display text-[11px] font-semibold tracking-wider uppercase text-slate-400 dark:text-slate-500">
              Jinderman Labs
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/50 dark:bg-black/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Navigationsmeny"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-64 bg-white dark:bg-[#0A0F1A] h-full border-r border-slate-200 dark:border-white/[0.08] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <Radar className="w-5 h-5 text-[#0369A1] dark:text-sky-400 shrink-0" />
                <span className="font-display text-[13px] leading-[1.15] font-bold tracking-wider uppercase text-slate-950 dark:text-white">
                  PEACE LOVE &amp;
                  <span className="block text-[#0369A1] dark:text-sky-400">CLOUD CREDIT</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Stäng meny"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarLinks(() => setMobileMenuOpen(false))}
            <div className="p-4 border-t border-slate-200 dark:border-white/[0.08]">
              <span className="font-display text-[11px] font-semibold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                Jinderman Labs
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean SaaS Top Bar (Breadcrumb left, Theme & Account actions right) */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-[#070B14]/80 backdrop-blur-xl border-b border-slate-200 dark:border-white/[0.08] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Öppna navigationsmeny"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 whitespace-nowrap hidden sm:inline tracking-wide text-xs font-medium">
                PEACE LOVE &amp; CLOUD CREDIT
              </span>
              <span className="text-slate-300 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-950 dark:text-white truncate">
                {currentNav.breadcrumb}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Byt till ljust läge' : 'Byt till mörkt läge'}
              title={theme === 'dark' ? 'Byt till ljust läge' : 'Byt till mörkt läge'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.09] transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Ljust</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#0369A1]" />
                  <span className="hidden sm:inline">Mörkt</span>
                </>
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-600 dark:text-slate-400 hidden sm:inline truncate max-w-[180px]">
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.09] transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Logga ut
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.1] transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
                Logga in
              </button>
            )}
          </div>
        </header>

        {authError && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 p-3 rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50 dark:bg-rose-950/40 text-xs text-red-800 dark:text-rose-200 flex items-center justify-between gap-2">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              aria-label="Stäng felmeddelande"
              className="text-red-700 dark:text-rose-300 hover:text-red-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Active Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {activeTab === 'catalog' && (
            <CatalogView
              deals={deals}
              claims={claims}
              bookmarks={bookmarks}
              onToggleBookmark={handleToggleBookmark}
              onNavigateToFavorites={() => setActiveTab('favorites')}
              loading={dealsLoading}
              error={dealsError}
              profile={profile}
              onProfileChange={handleProfileChange}
              onSelectDeal={(deal) => setSelectedDeal(deal)}
              onOpenAddDeal={() => {
                setAddDealInitialText('');
                setAddDealSourceLabel('Manuell inmatning');
                setAddDealOpen(true);
              }}
              onNavigateToVoice={() => setActiveTab('audio')}
              semanticResults={semanticResults}
              semanticQueryLabel={semanticQueryLabel}
              onRunSemanticSearch={handleRunSemanticSearch}
              onClearSemanticSearch={() => {
                setSemanticResults(null);
                setSemanticQueryLabel('');
                setSemanticError(null);
              }}
              semanticLoading={semanticLoading}
              semanticError={semanticError}
            />
          )}

          {activeTab === 'favorites' && (
            <FavoritesView
              deals={deals}
              bookmarks={bookmarks}
              isSignedIn={Boolean(user)}
              onRequestSignIn={() => void handleSignIn()}
              onUpdateBookmark={handleUpdateBookmark}
              onRemoveBookmark={handleToggleBookmark}
              onSelectDeal={(deal) => setSelectedDeal(deal)}
              onClaimDeal={(deal) => {
                setPreselectedClaimDeal(deal);
                setActiveTab('portfolio');
              }}
              onBrowseCatalog={() => setActiveTab('catalog')}
            />
          )}

          {activeTab === 'portfolio' && (
            <PortfolioView
              deals={deals}
              claims={claims}
              bookmarks={bookmarks}
              profile={profile}
              favoriteDealIds={bookmarks.map((b) => b.dealId)}
              isSignedIn={Boolean(user)}
              userEmail={user?.email ?? null}
              alertSettings={alertSettings}
              alertDeliveries={alertDeliveries}
              preselectedDeal={preselectedClaimDeal}
              onClearPreselectedDeal={() => setPreselectedClaimDeal(null)}
              onRequestSignIn={() => void handleSignIn()}
              onClaimAdded={(claim) => setClaims((prev) => [...prev, claim])}
              onClaimDeleted={(claimId) =>
                setClaims((prev) => prev.filter((c) => c.id !== claimId))
              }
              onAlertSettingsUpdated={(next) => setAlertSettings(next)}
              onAlertDeliveryLogged={(delivery) =>
                setAlertDeliveries((prev) => [delivery, ...prev].slice(0, 10))
              }
              onSelectDeal={(deal) => setSelectedDeal(deal)}
            />
          )}

          {activeTab === 'research' && (
            <DeepResearchView
              profile={profile}
              isSignedIn={Boolean(user)}
              savedReports={savedReports}
              onRequestSignIn={() => void handleSignIn()}
              onReportSaved={(report) => setSavedReports((prev) => [report, ...prev])}
              onImportFinding={handleOpenImportModal}
            />
          )}

          {activeTab === 'advisor' && (
            <AdvisorView
              profile={profile}
              isSignedIn={Boolean(user)}
              messages={chatMessages}
              onMessagesChange={setChatMessages}
              onImportFinding={handleOpenImportModal}
            />
          )}

          {activeTab === 'audio' && (
            <AudioTranscribeView
              onMatchTranscriptInCatalog={(transcript) => {
                setActiveTab('catalog');
                void handleRunSemanticSearch(transcript);
              }}
              onExtractDealFromTranscript={(transcript) =>
                handleOpenImportModal(transcript, 'Rösttranskribering')
              }
            />
          )}
        </main>

        <footer className="lg:hidden px-4 sm:px-6 pb-5 pt-2 flex justify-end">
          <span className="font-display text-[11px] font-semibold tracking-wider uppercase text-slate-400 dark:text-slate-500">
            Jinderman Labs
          </span>
        </footer>
      </div>

      {/* Deal Detail Inspector Drawer */}
      <DealInspectorDrawer
        deal={selectedDeal}
        isBookmarked={Boolean(selectedDeal && bookmarks.some((b) => b.dealId === selectedDeal.id))}
        onToggleBookmark={handleToggleBookmark}
        onClose={() => setSelectedDeal(null)}
        onClaimDeal={(deal) => {
          setSelectedDeal(null);
          setPreselectedClaimDeal(deal);
          setActiveTab('portfolio');
        }}
        onDealVerified={handleDealVerified}
      />

      {/* Add / Extract Deal Modal */}
      <AddDealModal
        isOpen={addDealOpen}
        isSignedIn={Boolean(user)}
        initialRawText={addDealInitialText}
        initialSourceLabel={addDealSourceLabel}
        onClose={() => setAddDealOpen(false)}
        onRequestSignIn={() => void handleSignIn()}
        onDealCreated={(created) => {
          setDeals((prev) => [created, ...prev]);
          setSelectedDeal(created);
        }}
      />
    </div>
  );
}
