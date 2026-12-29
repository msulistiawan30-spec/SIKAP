import React, { useEffect, useState, useCallback } from 'react';
import {
  LogOut,
  Menu,
  X,
  LayoutDashboard,
  FileSpreadsheet,
  UserCircle,
  ShieldCheck,
  Search,
  Cloud,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import {
  APP_NAME,
  BERAKHLAK_VALUES,
  EAST_JAVA_LOGO_URL,
  SCHOOL_LOGO_URL,
  DEFAULT_INSTITUTION,
  MONTH_DISPLAY_NAMES,
  formatPeriodKey,
  normalizeEmail,
  type BerakhlakMeta,
} from './lib/constants';
import {
  formatGoogleAuthError,
  getCachedDriveAccessToken,
  isAuthInProgress,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
} from './lib/firebase';
import {
  ensureBootstrapAdminAccount,
  getInstitutionConfig,
  getMyPrivateProfile,
  getUserAccount,
  isBootstrapAdminEmail,
  linkUserUidOnLogin,
  listMyMonthlyReports,
  saveMonthlyReport,
} from './lib/firestoreService';
import {
  DriveAuthExpiredError,
  setFolderAnyoneCanView,
} from './lib/driveService';
import type {
  InstitutionConfig,
  UserAccount,
  UserMonthlyReport,
  UserPrivateProfile,
} from './lib/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { UserDashboard } from './components/UserDashboard';
import { ReportsWorkspace } from './components/ReportsWorkspace';
import { ProfileView } from './components/ProfileView';
import { AdminDashboard } from './components/AdminDashboard';

type ViewKey = 'dashboard' | 'reports' | 'profile' | 'admin';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function SikapApp() {
  const now = new Date();
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuggestNewTab, setAuthSuggestNewTab] = useState<boolean>(false);

  const [account, setAccount] = useState<UserAccount | null>(null);
  const [privateProfile, setPrivateProfile] = useState<UserPrivateProfile | null>(null);
  const [institution, setInstitution] = useState<InstitutionConfig>({
    ...DEFAULT_INSTITUTION,
  });
  const [myReports, setMyReports] = useState<UserMonthlyReport[]>([]);

  const [view, setView] = useState<ViewKey>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [driveConnected, setDriveConnected] = useState<boolean>(false);
  const [clockText, setClockText] = useState<string>('');
  const [dateText, setDateText] = useState<string>('');

  const [reportPeriod, setReportPeriod] = useState<{ year: number; month: number }>({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [autoOpenValueKey, setAutoOpenValueKey] = useState<BerakhlakMeta['key'] | null>(
    null
  );

  const [globalNotice, setGlobalNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Live Indonesian clock for top workspace bar (matches screenshot)
  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      setClockText(
        d.toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        })
      );
      setDateText(
        `${d.getDate()} ${MONTH_DISPLAY_NAMES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  const loadAuthorizedData = useCallback(async (verifiedAccount: UserAccount) => {
    const [inst, priv, reps] = await Promise.all([
      getInstitutionConfig(),
      getMyPrivateProfile(verifiedAccount.email),
      listMyMonthlyReports(verifiedAccount.email),
    ]);
    setInstitution(inst);
    setPrivateProfile(priv);
    setMyReports(reps);
    setDriveConnected(Boolean(getCachedDriveAccessToken()));
  }, []);

  const verifyFirebaseUser = useCallback(
    async (firebaseUser: import('firebase/auth').User | null) => {
      if (!firebaseUser) {
        setAccount(null);
        setPrivateProfile(null);
        setMyReports([]);
        setDriveConnected(false);
        setIsCheckingAuth(false);
        return;
      }

      const email = normalizeEmail(firebaseUser.email || '');
      if (!email || !firebaseUser.emailVerified) {
        await signOutUser();
        setAccount(null);
        setAuthError('Email akun Google Anda belum terverifikasi.');
        setIsCheckingAuth(false);
        return;
      }

      try {
        let userAccount: UserAccount | null = null;
        if (isBootstrapAdminEmail(email)) {
          userAccount = await ensureBootstrapAdminAccount(firebaseUser);
        } else {
          userAccount = await getUserAccount(email);
        }

        if (!userAccount || userAccount.status !== 'active') {
          await signOutUser();
          setAccount(null);
          setPrivateProfile(null);
          setMyReports([]);
          setAuthError('Akun belum terdaftar, hubungi administrator');
          setIsCheckingAuth(false);
          return;
        }

        if (!userAccount.uid && firebaseUser.uid) {
          void linkUserUidOnLogin(email, firebaseUser.uid).catch(() => {});
        }

        setAccount(userAccount);
        setAuthError(null);
        await loadAuthorizedData(userAccount);
      } catch (err) {
        console.error('Auth verification error:', err);
        await signOutUser();
        setAccount(null);
        setAuthError('Akun belum terdaftar, hubungi administrator');
      } finally {
        setIsCheckingAuth(false);
      }
    },
    [loadAuthorizedData]
  );

  useEffect(() => {
    const unsub = subscribeToAuth((firebaseUser) => {
      if (isAuthInProgress()) return;
      void verifyFirebaseUser(firebaseUser);
    });
    return unsub;
  }, [verifyFirebaseUser]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setAuthSuggestNewTab(false);
    try {
      const result = await signInWithGoogle();
      setDriveConnected(Boolean(result.driveAccessToken));
      await verifyFirebaseUser(result.user);
    } catch (err) {
      console.error('Sign in failed:', err);
      const formatted = formatGoogleAuthError(err);
      setAuthError(formatted.message);
      setAuthSuggestNewTab(formatted.suggestNewTab);
      setIsCheckingAuth(false);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setAccount(null);
    setPrivateProfile(null);
    setMyReports([]);
    setDriveConnected(false);
    setAuthSuggestNewTab(false);
    setView('dashboard');
    setSidebarOpen(false);
  };

  const handleNeedReauth = async (): Promise<string | null> => {
    try {
      const result = await signInWithGoogle({ forceConsent: true });
      setDriveConnected(Boolean(result.driveAccessToken));
      return result.driveAccessToken;
    } catch (err) {
      const formatted = formatGoogleAuthError(err);
      setGlobalNotice({
        type: 'err',
        text: formatted.message,
      });
      return null;
    }
  };

  const refreshMyReports = useCallback(async () => {
    if (!account) return;
    const reps = await listMyMonthlyReports(account.email);
    setMyReports(reps);
  }, [account]);

  const handleAutoShareFolder = async (target: UserMonthlyReport) => {
    if (!target.driveMonthFolderId || !account) return;
    let token = getCachedDriveAccessToken();
    if (!token) {
      token = await handleNeedReauth();
      if (!token) return;
    }

    try {
      const url = await setFolderAnyoneCanView(token, target.driveMonthFolderId);
      const updated: UserMonthlyReport = {
        ...target,
        driveMonthFolderUrl: url,
        isPublicShared: true,
      };
      await saveMonthlyReport(updated);
      await refreshMyReports();
      setGlobalNotice({
        type: 'ok',
        text: `Folder ${MONTH_DISPLAY_NAMES[target.month - 1]} ${target.year} otomatis diatur ke "Siapa saja yang memiliki link dapat melihat".`,
      });
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setDriveConnected(false);
        setGlobalNotice({ type: 'err', text: err.message });
      } else {
        setGlobalNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Gagal mengubah izin folder Drive.',
        });
      }
    }
  };

  const handleOpenPeriod = (year: number, month: number) => {
    setReportPeriod({ year, month });
    setView('reports');
    setSidebarOpen(false);
  };

  const handleQuickOpenValue = (year: number, month: number, meta: BerakhlakMeta) => {
    setReportPeriod({ year, month });
    setAutoOpenValueKey(meta.key);
    setView('reports');
    setSidebarOpen(false);
  };

  const handlePeriodChanged = useCallback((year: number, month: number) => {
    setReportPeriod((prev) =>
      prev.year === year && prev.month === month ? prev : { year, month }
    );
  }, []);

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <div className="w-9 h-9 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin mb-3" />
        <p className="text-sm font-medium text-slate-600">Memverifikasi sesi akun...</p>
      </div>
    );
  }

  if (!account) {
    return (
      <LoginScreen
        onSignIn={() => void handleSignIn()}
        isSigningIn={isSigningIn}
        errorMessage={authError}
        suggestNewTab={authSuggestNewTab}
      />
    );
  }

  const activePeriodKey = formatPeriodKey(reportPeriod.year, reportPeriod.month);
  const activeReportDoc = myReports.find((r) => r.period === activePeriodKey);
  const activeDoneCount = activeReportDoc
    ? BERAKHLAK_VALUES.filter((v) => Boolean(activeReportDoc.values?.[v.key]?.driveFileId))
        .length
    : 0;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      {/* Brand Lockup */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100 shrink-0">
        <button
          type="button"
          onClick={() => {
            setView('dashboard');
            setSidebarOpen(false);
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="w-7 h-7 rounded-md bg-slate-50 border border-slate-200 p-0.5 flex items-center justify-center overflow-hidden">
              <img
                src={institution.logoDataUrl || EAST_JAVA_LOGO_URL}
                alt="Logo Provinsi Jawa Timur"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="w-7 h-7 rounded-md bg-slate-50 border border-slate-200 p-0.5 flex items-center justify-center overflow-hidden">
              <img
                src={SCHOOL_LOGO_URL}
                alt="Logo SMK Negeri Dander"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
          </div>
          <div className="leading-tight min-w-0">
            <p className="text-sm font-bold text-slate-900 tracking-tight truncate">{APP_NAME}</p>
            <p className="text-[10px] font-medium text-slate-500 truncate">SMK Negeri Dander</p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {/* Logged-in Profile Mini Card */}
        <div className="flex items-center gap-3 px-2">
          <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
            {getInitials(account.name)}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">{account.name}</p>
            <p className="text-[10px] font-medium text-emerald-700 truncate">
              {account.role === 'admin' ? 'Administrator Sistem' : 'Pegawai Aktif'}
            </p>
          </div>
        </div>

        {/* Active Period Switcher */}
        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
            <Calendar className="w-3 h-3 text-blue-600" />
            Periode Aktif
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={reportPeriod.month}
              onChange={(e) =>
                setReportPeriod((p) => ({ ...p, month: Number(e.target.value) }))
              }
              className="text-xs font-semibold bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-800"
              aria-label="Bulan aktif"
            >
              {MONTH_DISPLAY_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={reportPeriod.year}
              onChange={(e) =>
                setReportPeriod((p) => ({ ...p, year: Number(e.target.value) }))
              }
              className="text-xs font-semibold bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-800 tabular-nums"
              aria-label="Tahun aktif"
            >
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* UTAMA */}
        <div className="space-y-1">
          <p className="px-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
            Utama
          </p>
          <button
            type="button"
            onClick={() => {
              setView('dashboard');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              view === 'dashboard'
                ? 'bg-gradient-to-r from-slate-900 to-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            Dashboard Overview
          </button>
          <button
            type="button"
            onClick={() => {
              setView('reports');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              view === 'reports'
                ? 'bg-gradient-to-r from-slate-900 to-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              7 Laporan SKP
            </span>
            <span
              className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                view === 'reports'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {activeDoneCount}/7
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setView('profile');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              view === 'profile'
                ? 'bg-gradient-to-r from-slate-900 to-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <UserCircle className="w-4 h-4 shrink-0" />
            Profil &amp; Tanda Tangan
          </button>
        </div>

        {/* DIRECT 7 BERAKHLAK QUICK JUMP */}
        <div className="space-y-0.5">
          <p className="px-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
            Akses Cepat BerAKHLAK
          </p>
          {BERAKHLAK_VALUES.map((v) => {
            const done = Boolean(activeReportDoc?.values?.[v.key]?.driveFileId);
            return (
              <button
                key={v.key}
                type="button"
                onClick={() => handleQuickOpenValue(reportPeriod.year, reportPeriod.month, v)}
                className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <span className="truncate">
                  {v.index}. {v.title}
                </span>
                {done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <span
                    className="w-2 h-2 rounded-full shrink-0 opacity-60"
                    style={{ backgroundColor: v.accentColor }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* ADMIN SECTION */}
        {account.role === 'admin' && (
          <div className="space-y-1 pt-2 border-t border-slate-100">
            <p className="px-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Administrator
            </p>
            <button
              type="button"
              onClick={() => {
                setView('admin');
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                view === 'admin'
                  ? 'bg-gradient-to-r from-slate-900 to-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Status, User &amp; Kop
            </button>
          </div>
        )}
      </div>

      {/* Bottom Sign-Out */}
      <div className="p-3 border-t border-slate-100 shrink-0">
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar Akun
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Crisp Top Workspace Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 hidden sm:block">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (e.target.value.trim() && view === 'dashboard') {
                    setView('reports');
                  }
                }}
                placeholder="Cari nilai BerAKHLAK..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white transition-colors"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleNeedReauth()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                driveConnected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
              }`}
              title={
                driveConnected
                  ? 'Google Drive terhubung. Klik untuk menyegarkan izin.'
                  : 'Klik untuk menghubungkan izin Google Drive.'
              }
            >
              <Cloud className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {driveConnected ? 'Drive Aktif' : 'Hubungkan Drive'}
              </span>
            </button>

            <div className="hidden md:flex items-center gap-2 text-xs font-mono tabular-nums">
              <span className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                {dateText}
              </span>
              <span className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-semibold">
                {clockText}
              </span>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
          {globalNotice && (
            <div
              role="status"
              className={`mb-5 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm ${
                globalNotice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span>{globalNotice.text}</span>
              <button
                type="button"
                onClick={() => setGlobalNotice(null)}
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="Tutup pemberitahuan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {view === 'dashboard' && (
            <UserDashboard
              account={account}
              reports={myReports}
              activeYear={reportPeriod.year}
              activeMonth={reportPeriod.month}
              hasSignature={Boolean(privateProfile?.signatureDataUrl)}
              onOpenPeriod={handleOpenPeriod}
              onQuickOpenValue={handleQuickOpenValue}
              onGoToProfile={() => setView('profile')}
              onRequestShareFolder={(rep) => void handleAutoShareFolder(rep)}
            />
          )}

          {view === 'reports' && (
            <ReportsWorkspace
              account={account}
              institution={institution}
              privateProfile={privateProfile}
              initialYear={reportPeriod.year}
              initialMonth={reportPeriod.month}
              autoOpenValueKey={autoOpenValueKey}
              onClearAutoOpen={() => setAutoOpenValueKey(null)}
              searchFilter={searchQuery}
              onPeriodChanged={handlePeriodChanged}
              onReportsMutated={() => void refreshMyReports()}
              onNeedReauth={handleNeedReauth}
              onRequestShareFolder={(rep) => void handleAutoShareFolder(rep)}
            />
          )}

          {view === 'profile' && (
            <ProfileView
              account={account}
              signatureDataUrl={privateProfile?.signatureDataUrl}
              onProfileUpdated={(nextAccount, nextSig) => {
                setAccount(nextAccount);
                setPrivateProfile((prev) => ({
                  ownerEmail: nextAccount.email,
                  introParagraphs: prev?.introParagraphs ?? {},
                  signatureDataUrl: nextSig,
                }));
              }}
            />
          )}

          {view === 'admin' && account.role === 'admin' && (
            <AdminDashboard
              currentAdmin={account}
              institution={institution}
              onInstitutionUpdated={(next) => setInstitution(next)}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white py-4 px-6 text-center text-xs text-slate-500 space-y-1">
          <p>
            © 2026 <span className="font-semibold text-slate-900">SMKN DANDER</span> • Seluruh Hak Cipta Dilindungi
          </p>
          <p>
            Build &amp; Powered by{' '}
            <span className="font-semibold text-blue-600">
              M. Eko Haris Sulistiawan, S.Sos
            </span>
          </p>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SikapApp />
    </ErrorBoundary>
  );
}
