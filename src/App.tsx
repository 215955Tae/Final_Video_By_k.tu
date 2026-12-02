import { useCallback, useEffect, useState } from 'react';
import { Footer, Navbar, PageKey } from './components/Navbar';
import { ToastContainer, ToastMessage } from './components/ToastContainer';
import { VideoModal } from './components/VideoModal';
import { VoteModal } from './components/VoteModal';
import { AdminPage } from './pages/AdminPage';
import { GalleryPage } from './pages/GalleryPage';
import { HallOfFamePage } from './pages/HallOfFamePage';
import { HomePage } from './pages/HomePage';
import { SubmitPage } from './pages/SubmitPage';
import { DashboardResponse, PublicWork } from './types';

export type ThemeMode = 'dark' | 'light';

const getInitialTheme = (): ThemeMode => {
  if (typeof window === 'undefined') return 'dark';
  try {
    return window.localStorage.getItem('showcase-theme') === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
};

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [currentPage, setCurrentPage] = useState<PageKey>('home');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Admin bearer token kept strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    try {
      window.localStorage.setItem('showcase-theme', theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Modals
  const [watchingWork, setWatchingWork] = useState<PublicWork | null>(null);
  const [votingWork, setVotingWork] = useState<PublicWork | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const [proxyAuthBlocked, setProxyAuthBlocked] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingDashboard((prev) => prev);
      setDashboardError(null);
    }

    const maxAttempts = silent ? 1 : 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const res = await fetch('/api/dashboard', {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const text = await res.text();

        if (!res.ok) {
          if (silent) return;
          if (res.status === 403) {
            setProxyAuthBlocked(true);
            setDashboardError('เบราว์เซอร์บล็อกคุกกี้ในหน้าพรีวิว (HTTP 403) กรุณาเปิดหน้าเว็บในแท็บใหม่');
            setLoadingDashboard(false);
            return;
          }
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          if (res.status === 404) {
            const host = typeof window !== 'undefined' ? window.location.hostname : '';
            const isSharedPre = host.startsWith('ais-pre-');
            setDashboardError(
              isSharedPre
                ? 'ลิงก์ Shared App (ais-pre) นี้ยังไม่ได้เผยแพร่เวอร์ชันล่าสุดหรือเซสชันหมดอายุ (HTTP 404) กรุณาเปิดใช้งานจากหน้า Preview หลักใน AI Studio หรือกดแชร์แอปใหม่อีกครั้ง'
                : `ไม่พบเส้นทาง API บนเซิร์ฟเวอร์ (${host || 'localhost'} · HTTP 404) กรุณากดรีเฟรชหน้าเว็บใหม่ทั้งหมด`
            );
          } else {
            setDashboardError(`ไม่สามารถโหลดข้อมูลจากเซิร์ฟเวอร์ได้ (HTTP ${res.status})`);
          }
          setLoadingDashboard(false);
          return;
        }

        if (!contentType.includes('application/json') && !text.trim().startsWith('{')) {
          if (silent) return;
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          setProxyAuthBlocked(true);
          setDashboardError('พร็อกซีตอบกลับเป็นหน้าเว็บแทนข้อมูลระบบ กรุณาเปิดหน้าเว็บในแท็บใหม่หรือรีเฟรช');
          setLoadingDashboard(false);
          return;
        }

        const data: DashboardResponse = JSON.parse(text);
        setProxyAuthBlocked(false);
        setDashboardError(null);
        setDashboard(data);
        setLoadingDashboard(false);
        return;
      } catch {
        if (silent) return;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        setDashboardError('การเชื่อมต่อเซิร์ฟเวอร์ขัดข้อง กรุณากดลองใหม่อีกครั้ง');
      }
    }
    if (!silent) {
      setLoadingDashboard(false);
    }
  }, []);

  // Record one visit per browser session
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('showcase-visited')) return;
      window.sessionStorage.setItem('showcase-visited', '1');
    } catch {
      // continue if sessionStorage unavailable
    }
    fetch('/api/visit', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { totalViews?: number } | null) => {
        if (payload && typeof payload.totalViews === 'number') {
          setDashboard((prev) =>
            prev
              ? { ...prev, stats: { ...prev.stats, totalViews: payload.totalViews! } }
              : prev
          );
        }
      })
      .catch(() => {
        // ignore transient visit ping error
      });
  }, []);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard, refreshSignal]);

  // Real-time background refresh every 15s
  useEffect(() => {
    const timer = window.setInterval(() => {
      loadDashboard(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadDashboard]);

  const handleNavigate = (page: PageKey) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleVoteSuccess = (_workId: string, _newCount: number, message: string) => {
    pushToast(message, 'success');
    setRefreshSignal((s) => s + 1);
  };

  const siteName = dashboard?.settings?.siteName || 'Student Video Showcase';
  const currentYear = dashboard?.settings?.currentAcademicYear || '2569';
  const voteOpen = dashboard?.settings?.voteOpen ?? true;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#060914] dark:text-slate-100 transition-colors duration-200">
      <Navbar
        siteName={siteName}
        currentPage={currentPage}
        onNavigate={handleNavigate}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {proxyAuthBlocked && (
        <div className="max-w-7xl mx-auto w-full px-4 md:px-8 pt-4">
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-500/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              เบราว์เซอร์บล็อกคุกกี้ยืนยันตัวตนในหน้าพรีวิว ทำให้ส่งคำขอไปยังเซิร์ฟเวอร์ไม่ได้ (HTTP 403) กรุณาเปิดหน้าเว็บในแท็บใหม่เพื่อใช้งานเต็มรูปแบบ
            </span>
            <a
              href={typeof window !== 'undefined' ? window.location.href : '/'}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs text-center hover:bg-amber-400"
            >
              เปิดเว็บในแท็บใหม่
            </a>
          </div>
        </div>
      )}

      <main className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            data={dashboard}
            loading={loadingDashboard}
            error={dashboardError}
            refreshSignal={refreshSignal}
            onRetry={() => loadDashboard(false)}
            onNavigate={handleNavigate}
            onWatch={setWatchingWork}
            onVote={setVotingWork}
          />
        )}

        {currentPage === 'submit' && (
          <SubmitPage
            settings={dashboard?.settings || null}
            onSuccessToast={(m) => pushToast(m, 'success')}
            onErrorToast={(m) => pushToast(m, 'error')}
            onSubmitted={() => setRefreshSignal((s) => s + 1)}
          />
        )}

        {currentPage === 'gallery' && (
          <GalleryPage
            settings={dashboard?.settings || null}
            refreshSignal={refreshSignal}
            onWatch={setWatchingWork}
            onVote={setVotingWork}
          />
        )}

        {currentPage === 'halloffame' && (
          <HallOfFamePage
            defaultYear={currentYear}
            refreshSignal={refreshSignal}
            onWatch={setWatchingWork}
            onVote={setVotingWork}
          />
        )}

        {currentPage === 'admin' && (
          <AdminPage
            token={adminToken}
            onSetToken={setAdminToken}
            onSuccessToast={(m) => pushToast(m, 'success')}
            onErrorToast={(m) => pushToast(m, 'error')}
            onDataChanged={() => setRefreshSignal((s) => s + 1)}
          />
        )}
      </main>

      <Footer
        siteName={siteName}
        onNavigate={handleNavigate}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <VideoModal
        work={watchingWork}
        onClose={() => setWatchingWork(null)}
        onVote={setVotingWork}
      />

      <VoteModal
        work={votingWork}
        voteOpen={voteOpen}
        onClose={() => setVotingWork(null)}
        onVoteSuccess={handleVoteSuccess}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
