import React from 'react';
import { Film, Grid, Home, ShieldCheck, Trophy, Upload } from 'lucide-react';

export type PageKey = 'home' | 'gallery' | 'halloffame' | 'submit' | 'admin';

interface NavbarProps {
  siteName: string;
  currentPage: PageKey;
  onNavigate: (page: PageKey) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ siteName, currentPage, onNavigate }) => {
  const navLinks: Array<{ key: PageKey; label: string }> = [
    { key: 'home', label: 'หน้าแรก' },
    { key: 'gallery', label: 'คลังผลงาน' },
    { key: 'halloffame', label: 'หอเกียรติยศ' },
    { key: 'admin', label: 'ผู้ดูแลระบบ' },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 h-14 md:h-16 bg-[#060914]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-base md:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md px-1"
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
                      ? 'text-white border-blue-500'
                      : 'text-slate-400 border-transparent hover:text-slate-100 hover:border-white/25'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA action */}
          <div className="shrink-0">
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
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#060914]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center"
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
                active ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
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

export const Footer: React.FC<{ siteName: string; onNavigate: (page: PageKey) => void }> = ({
  siteName,
  onNavigate,
}) => (
  <footer className="border-t border-white/10 mt-20 py-8 pb-24 md:pb-8">
    <div className="max-w-7xl mx-auto px-4 md:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
      <div className="flex items-center gap-2">
        <Film className="w-4 h-4 text-blue-500" />
        <span>{siteName} · ระบบรวบรวมผลงานวิดีโอนักเรียน</span>
      </div>
      <div className="flex items-center gap-6">
        <button type="button" onClick={() => onNavigate('gallery')} className="hover:text-slate-200 transition-colors">
          คลังผลงาน
        </button>
        <button type="button" onClick={() => onNavigate('halloffame')} className="hover:text-slate-200 transition-colors">
          หอเกียรติยศ
        </button>
        <button type="button" onClick={() => onNavigate('admin')} className="hover:text-slate-200 transition-colors">
          ผู้ดูแลระบบ &amp; Apps Script
        </button>
      </div>
    </div>
  </footer>
);
