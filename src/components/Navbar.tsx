import React from 'react';
import { Film, Grid, Home, Moon, ShieldCheck, Sun, Trophy, Upload } from 'lucide-react';

export type PageKey = 'home' | 'gallery' | 'halloffame' | 'submit' | 'admin';
export type ThemeMode = 'dark' | 'light';

interface NavbarProps {
  siteName: string;
  currentPage: PageKey;
  onNavigate: (page: PageKey) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  siteName,
  currentPage,
  onNavigate,
  theme,
  onToggleTheme,
}) => {
  const navLinks: Array<{ key: PageKey; label: string }> = [
    { key: 'home', label: 'หน้าแรก' },
    { key: 'gallery', label: 'คลังผลงาน' },
    { key: 'halloffame', label: 'หอเกียรติยศ' },
    { key: 'admin', label: 'ผู้ดูแลระบบ' },
  ];

  const isDark = theme === 'dark';

  return (
    <>
      <header className="sticky top-0 z-40 h-14 md:h-16 bg-white/90 dark:bg-[#060914]/90 backdrop-blur-md border-b border-slate-200 dark:border-white/10 transition-colors duration-200">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md px-1"
          >
            {siteName || 'Student Video Showcase'}
          </button>

          {/* Zone 2: 4 single-line text navigation links */}
          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-7">
            {navLinks.map((item) => {
              const active = currentPage === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onNavigate(item.key)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    active
                      ? 'text-slate-900 dark:text-white border-blue-600 dark:border-blue-500'
                      : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-white/25'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme toggle + primary CTA action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
              title={isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
              aria-pressed={!isDark}
              className="min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {isDark ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="hidden sm:inline">โหมดสว่าง</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="hidden sm:inline">โหมดมืด</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('submit')}
              className="min-h-[40px] px-4 py-2 rounded-lg text-xs md:text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              ส่งผลงาน
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Thumb-Zone Tab Bar (56px height, compliant with <=15% viewport sticky cap) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-[#060914]/95 backdrop-blur-md border-t border-slate-200 dark:border-white/10 grid grid-cols-5 items-center transition-colors duration-200"
      >
        {[
          { key: 'home' as PageKey, label: 'หน้าแรก', icon: Home },
          { key: 'gallery' as PageKey, label: 'คลัง', icon: Grid },
          { key: 'submit' as PageKey, label: 'ส่งผลงาน', icon: Upload },
          { key: 'halloffame' as PageKey, label: 'Top 10', icon: Trophy },
          { key: 'admin' as PageKey, label: 'แอดมิน', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = currentPage === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onNavigate(tab.key)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};

export const Footer: React.FC<{
  siteName: string;
  onNavigate: (page: PageKey) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}> = ({ siteName, onNavigate, theme, onToggleTheme }) => (
  <footer className="border-t border-slate-200 dark:border-white/10 mt-20 py-8 pb-24 md:pb-8 transition-colors duration-200">
    <div className="max-w-7xl mx-auto px-4 md:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
      <div className="flex items-center gap-2">
        <Film className="w-4 h-4 text-blue-600 dark:text-blue-500" />
        <span>{siteName} · ระบบรวบรวมผลงานวิดีโอนักเรียน</span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-5">
        <button
          type="button"
          onClick={() => onNavigate('gallery')}
          className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
        >
          คลังผลงาน
        </button>
        <button
          type="button"
          onClick={() => onNavigate('halloffame')}
          className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
        >
          หอเกียรติยศ
        </button>
        <button
          type="button"
          onClick={() => onNavigate('admin')}
          className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
        >
          ผู้ดูแลระบบ &amp; Apps Script
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>โหมดสว่าง</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-blue-600" />
              <span>โหมดมืด</span>
            </>
          )}
        </button>
      </div>
    </div>
  </footer>
);
