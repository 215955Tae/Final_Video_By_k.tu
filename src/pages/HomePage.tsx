import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Pause,
  Play,
  RefreshCw,
  ThumbsUp,
  Trophy,
} from 'lucide-react';
import { DashboardResponse, PublicWork } from '../types';
import { WorkCard } from '../components/WorkCard';
import { PageKey } from '../components/Navbar';
import { LeaderboardSection } from '../components/LeaderboardSection';

interface HomePageProps {
  data: DashboardResponse | null;
  loading: boolean;
  error?: string | null;
  refreshSignal: number;
  onRetry?: () => void;
  onNavigate: (page: PageKey) => void;
  onWatch: (work: PublicWork) => void;
  onVote: (work: PublicWork) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  data,
  loading,
  error,
  refreshSignal,
  onRetry,
  onNavigate,
  onWatch,
  onVote,
}) => {
  const [sliderPaused, setSliderPaused] = useState(false);
  const [featuredImgError, setFeaturedImgError] = useState(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [failedHeroIds, setFailedHeroIds] = useState<Record<string, boolean>>({});

  const heroWorksPool =
    data?.heroWorks && data.heroWorks.length > 0
      ? data.heroWorks
      : data?.yearlyTop10 || [];
  const validHeroSlides = heroWorksPool.filter(
    (w) => Boolean(w.thumbnailUrl) && !failedHeroIds[w.workId]
  );

  useEffect(() => {
    setHeroSlideIdx((prev) => (validHeroSlides.length > 0 ? prev % validHeroSlides.length : 0));
  }, [validHeroSlides.length]);

  useEffect(() => {
    if (validHeroSlides.length <= 1 || heroPaused) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % validHeroSlides.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [validHeroSlides.length, heroPaused]);

  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 space-y-12 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 h-80 bg-slate-200 dark:bg-[#0D1426] rounded-2xl" />
          <div className="lg:col-span-6 h-80 bg-slate-200 dark:bg-[#0D1426] rounded-2xl" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200 dark:bg-[#0D1426] rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-2xl mx-auto px-4 md:px-8 py-16">
        <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/15 rounded-2xl p-8 text-center space-y-5 shadow-sm dark:shadow-none">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center text-rose-600 dark:text-rose-400 mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">ไม่สามารถโหลดข้อมูลหน้าแรกได้</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {error || 'เซิร์ฟเวอร์กำลังเริ่มต้นใหม่หรือถูกบล็อกโดยพร็อกซีชั่วคราว กรุณาลองโหลดใหม่อีกครั้ง'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>โหลดข้อมูลใหม่อีกครั้ง</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/15 hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>รีเฟรชหน้าเว็บทั้งหมด</span>
            </button>
            <a
              href={typeof window !== 'undefined' ? window.location.href : '/'}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/15 hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center gap-2"
            >
              <span>เปิดหน้าเว็บในแท็บใหม่</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  const { stats, settings, featuredWork, weeklyPopularWorks, popularWorks, latestWorks, yearlyTop10 } = data;
  const activeHeroWork =
    validHeroSlides.length > 0 ? validHeroSlides[heroSlideIdx % validHeroSlides.length] : null;
  const weeklyWorks =
    weeklyPopularWorks && weeklyPopularWorks.length > 0 ? weeklyPopularWorks : popularWorks;
  const top10Cards = (
    yearlyTop10.length > 0
      ? yearlyTop10
      : data.top10Works && data.top10Works.length > 0
      ? data.top10Works
      : popularWorks
  ).slice(0, 10);
  const top10IsCurrentYear = yearlyTop10.length > 0;
  const rankedTop10 = top10Cards.map((work, index) => ({ work, rank: index + 1 }));
  const marqueeCycles = rankedTop10.length > 0 ? Math.max(1, Math.ceil(6 / rankedTop10.length)) : 1;
  const halfTrack = Array.from({ length: marqueeCycles }, (_, cycle) =>
    rankedTop10.map((entry) => ({
      ...entry,
      cycleKey: `${cycle}-${entry.work.workId}`,
    }))
  ).flat();
  const isLongTrack = halfTrack.length >= 8;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-14">
      {/* Split-Screen Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-5 py-2">
          <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
            กิจกรรมการประกวดวิดีโอนักเรียน · ปีการศึกษา {stats.currentYear}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 dark:text-white leading-[1.15] tracking-tight text-balance">
            พื้นที่จัดแสดงผลงานวิดีโอสร้างสรรค์ของนักเรียน
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-base leading-relaxed max-w-xl">
            ยินดีต้อนรับสู่เวทีรวบรวมหนังสั้น สารคดี แอนิเมชัน และมิวสิกวิดีโอประจำปีของโรงเรียน
            ส่งผลงานของคุณและร่วมโหวตให้กำลังใจผู้สร้างสรรค์ผลงานได้อย่างโปร่งใส
          </p>
          <div className="flex flex-wrap items-center gap-5 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('submit')}
              className="min-h-[48px] px-6 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 transition-all duration-150 flex items-center gap-2 whitespace-nowrap"
            >
              <span>ส่งผลงานเข้าประกวด</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('gallery')}
              className="min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors underline underline-offset-4 decoration-slate-400/50 dark:decoration-white/25 whitespace-nowrap"
            >
              สำรวจคลังผลงานทั้งหมด
            </button>
          </div>
        </div>

        <div
          className="lg:col-span-6 group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-900 dark:bg-[#0D1426] h-[280px] sm:h-[340px] lg:h-[390px] shadow-sm dark:shadow-none"
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
        >
          {activeHeroWork ? (
            <button
              type="button"
              onClick={() => onWatch(activeHeroWork)}
              className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label={`รับชมผลงาน ${activeHeroWork.workTitle}`}
            >
              <img
                key={activeHeroWork.workId}
                src={activeHeroWork.thumbnailUrl}
                alt={`ภาพปกผลงาน: ${activeHeroWork.workTitle}`}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedHeroIds((prev) => ({ ...prev, [activeHeroWork.workId]: true }))
                }
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-10 pointer-events-none">
                <span className="w-14 h-14 rounded-full bg-blue-600/90 text-white flex items-center justify-center shadow-xl">
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                </span>
              </span>
            </button>
          ) : (
            <img
              src="/src/assets/images/hero_cinema_showcase_1795749966702.jpg"
              alt="นักเรียนกำลังถ่ายทำภาพยนตร์สั้นในสตูดิโอ"
              referrerPolicy="no-referrer"
              className="w-full h-full lg:h-full object-cover"
            />
          )}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060914]/90 via-[#060914]/25 to-transparent" />

          {activeHeroWork && validHeroSlides.length > 1 && (
            <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setHeroSlideIdx(
                    (prev) => (prev - 1 + validHeroSlides.length) % validHeroSlides.length
                  )
                }
                aria-label="ภาพปกก่อนหน้า"
                className="w-9 h-9 rounded-lg bg-black/50 hover:bg-black/75 backdrop-blur-sm text-white flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setHeroSlideIdx((prev) => (prev + 1) % validHeroSlides.length)
                }
                aria-label="ภาพปกถัดไป"
                className="w-9 h-9 rounded-lg bg-black/50 hover:bg-black/75 backdrop-blur-sm text-white flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="absolute bottom-5 left-5 right-5 z-10 flex items-end justify-between gap-4">
            {activeHeroWork ? (
              <div className="min-w-0">
                <p className="text-xs text-blue-300 font-medium tabular-nums">
                  ผลงานปีการศึกษา {activeHeroWork.academicYear} ·{' '}
                  {activeHeroWork.voteCount.toLocaleString()} โหวต
                  {validHeroSlides.length > 1
                    ? ` · ${(heroSlideIdx % validHeroSlides.length) + 1} / ${validHeroSlides.length}`
                    : ''}
                </p>
                <button
                  type="button"
                  onClick={() => onWatch(activeHeroWork)}
                  className="text-left text-base sm:text-lg font-bold text-white hover:text-blue-300 hover:underline underline-offset-4 mt-0.5 line-clamp-1 transition-colors"
                >
                  {activeHeroWork.workTitle}
                </button>
                <p className="text-xs text-slate-300 truncate mt-0.5">
                  {activeHeroWork.studentName} · {activeHeroWork.classLevel} / {activeHeroWork.room}
                </p>
              </div>
            ) : (
              <div>
                <p className="text-xs text-blue-300 font-medium">
                  {settings.submitOpen ? 'เปิดรับผลงานถึงสิ้นภาคเรียน' : 'ปิดรับการส่งผลงานชั่วคราว'}
                </p>
                <p className="text-base font-semibold text-white mt-0.5">
                  {settings.siteName} · ปีการศึกษา {stats.currentYear}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => onNavigate('halloffame')}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-sm text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors"
            >
              ดู Top 10
            </button>
          </div>
        </div>
      </section>

      {/* Full-width 4-Column KPI Strip: Total Works, Visitors, Total Votes, Current Year */}
      <section
        aria-label="สถิติภาพรวมกิจกรรม"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm dark:shadow-none">
          <p className="text-xs text-slate-500 dark:text-slate-400">จำนวนผลงานทั้งหมด</p>
          <p className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
            {stats.totalWorks.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">
            ผู้สร้างสรรค์ {stats.totalCreators.toLocaleString()} คน
          </p>
        </div>

        <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm dark:shadow-none">
          <p className="text-xs text-slate-500 dark:text-slate-400">จำนวนผู้เข้าชม</p>
          <p className="text-2xl md:text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1.5">
            {(stats.totalViews ?? 0).toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">ยอดเข้าชมเว็บไซต์ทั้งหมด</p>
        </div>

        <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm dark:shadow-none">
          <p className="text-xs text-slate-500 dark:text-slate-400">จำนวนคะแนนโหวตทั้งหมด</p>
          <p className="text-2xl md:text-3xl font-bold text-blue-600 dark:text-blue-400 tabular-nums mt-1.5">
            {stats.totalVotes.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">นับคะแนนจริงแบบเรียลไทม์</p>
        </div>

        <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm dark:shadow-none">
          <p className="text-xs text-slate-500 dark:text-slate-400">ปีการศึกษาปัจจุบัน</p>
          <p className="text-2xl md:text-3xl font-bold text-violet-600 dark:text-violet-400 tabular-nums mt-1.5">
            {stats.currentYear}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">
            {settings.voteOpen ? 'เปิดระบบโหวตตามปกติ' : 'ปิดระบบโหวตชั่วคราว'}
          </p>
        </div>
      </section>

      {/* Featured Video (วิดีโอแนะนำ) */}
      <section className="space-y-5">
        <div>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
            วิดีโอแนะนำ (Featured Video)
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            ผลงานที่น่าสนใจและโดดเด่นประจำงานประกวด กดที่ชื่อผลงานเพื่อเปิดรับชมได้ทันที
          </p>
        </div>

        {!featuredWork ? (
          <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-8 md:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm dark:shadow-none">
            <div className="space-y-1.5">
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                ยังไม่มีวิดีโอแนะนำในขณะนี้
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                เมื่อมีผลงานที่ผ่านการอนุมัติ ผลงานเด่นประจำกิจกรรมจะถูกคัดเลือกมาแสดงในส่วนนี้โดยอัตโนมัติ
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('submit')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <span>ส่งผลงานเรื่องแรก</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <article className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 md:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-sm dark:shadow-none">
            <button
              type="button"
              onClick={() => onWatch(featuredWork)}
              className="lg:col-span-6 group relative aspect-video w-full rounded-xl overflow-hidden bg-slate-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label={`รับชมวิดีโอแนะนำ ${featuredWork.workTitle}`}
            >
              {!featuredImgError && featuredWork.thumbnailUrl ? (
                <img
                  src={featuredWork.thumbnailUrl}
                  alt={featuredWork.workTitle}
                  referrerPolicy="no-referrer"
                  onError={() => setFeaturedImgError(true)}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-900 via-[#121D3B] to-[#0A0F1F]">
                  <Film className="w-10 h-10 text-blue-400" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="w-14 h-14 rounded-full bg-blue-600/90 group-hover:bg-blue-500 text-white flex items-center justify-center shadow-xl transition-transform group-hover:scale-105">
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                </span>
              </span>
            </button>

            <div className="lg:col-span-6 space-y-4">
              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                ผลงานคัดสรร · {featuredWork.classLevel} / {featuredWork.room} · ปีการศึกษา {featuredWork.academicYear}
              </p>
              <h3 className="font-display text-2xl md:text-3xl font-bold leading-snug text-balance">
                <button
                  type="button"
                  onClick={() => onWatch(featuredWork)}
                  className="text-left text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-4 transition-colors"
                >
                  {featuredWork.workTitle}
                </button>
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                โดย {featuredWork.studentName}
                {featuredWork.members && featuredWork.members !== featuredWork.studentName
                  ? ` · ทีมผู้สร้าง: ${featuredWork.members}`
                  : ''}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                {featuredWork.description}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-white/10">
                <div>
                  <span className="text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {featuredWork.voteCount.toLocaleString()}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 ml-1.5">คะแนนโหวต</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onWatch(featuredWork)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 flex items-center gap-2 whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>รับชมวิดีโอ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onVote(featuredWork)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center gap-2 whitespace-nowrap"
                  >
                    <ThumbsUp className="w-4 h-4" />
                    <span>โหวตผลงานนี้</span>
                  </button>
                </div>
              </div>
            </div>
          </article>
        )}
      </section>

      {/* Top 10 Continuous Sliding Cards */}
      <section id="top10-showcase" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              {top10IsCurrentYear
                ? `10 อันดับยอดนิยม · ปีการศึกษา ${stats.currentYear}`
                : '10 อันดับผลงานยอดนิยม'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              การ์ดสไลด์อัปเดตอันดับจากคะแนนโหวตจริงในระบบ (ชี้เมาส์เพื่อหยุดและกดรับชมหรือโหวตได้ทันที)
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {rankedTop10.length > 0 && (
              <button
                type="button"
                onClick={() => setSliderPaused((prev) => !prev)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors shadow-sm dark:shadow-none"
                aria-pressed={sliderPaused}
              >
                {sliderPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>เล่นสไลด์ต่อ</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                    <span>หยุดสไลด์</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('halloffame')}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors shadow-sm dark:shadow-none"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>หน้าจัดอันดับทั้งหมด</span>
            </button>
          </div>
        </div>

        {rankedTop10.length === 0 ? (
          <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-10 text-center space-y-4 shadow-sm dark:shadow-none">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              ยังไม่มีผลงานที่ได้รับการอนุมัติในขณะนี้ เมื่อมีผลงานที่ผ่านการอนุมัติ การ์ด 10 อันดับแรกจะสไลด์แสดงที่นี่อัตโนมัติ
            </p>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('submit')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>ส่งผลงานเข้าประกวด</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="top10-marquee-viewport relative overflow-hidden rounded-2xl py-2">
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-16 bg-gradient-to-r from-slate-50 dark:from-[#060914] to-transparent z-20"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-16 bg-gradient-to-l from-slate-50 dark:from-[#060914] to-transparent z-20"
              aria-hidden="true"
            />

            <div
              className={`top10-marquee-track ${isLongTrack ? 'top10-marquee-track-long' : ''}`}
              data-paused={sliderPaused ? 'true' : 'false'}
            >
              <div className="flex gap-5 pr-5 shrink-0">
                {halfTrack.map(({ work, rank, cycleKey }) => (
                  <div key={`a-${cycleKey}`} className="w-[272px] sm:w-[308px] shrink-0">
                    <WorkCard
                      work={work}
                      rank={rank}
                      compact
                      onWatch={onWatch}
                      onVote={onVote}
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-5 pr-5 shrink-0" aria-hidden="true">
                {halfTrack.map(({ work, rank, cycleKey }) => (
                  <div key={`b-${cycleKey}`} className="w-[272px] sm:w-[308px] shrink-0">
                    <WorkCard
                      work={work}
                      rank={rank}
                      compact
                      onWatch={onWatch}
                      onVote={onVote}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Weekly Popular Works (ผลงานยอดนิยมประจำสัปดาห์) */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              ผลงานยอดนิยมประจำสัปดาห์
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              วิดีโอที่ได้รับความสนใจและคะแนนโหวตสูงสุดในรอบ 7 วันที่ผ่านมา
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
          >
            ดูทั้งหมด
          </button>
        </div>

        {weeklyWorks.length === 0 ? (
          <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-10 text-center text-sm text-slate-600 dark:text-slate-400 shadow-sm dark:shadow-none">
            ยังไม่มีผลงานที่ได้รับการอนุมัติในขณะนี้
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {weeklyWorks.map((work) => (
              <WorkCard key={work.workId} work={work} onWatch={onWatch} onVote={onVote} />
            ))}
          </div>
        )}
      </section>

      {/* New Works (ผลงานมาใหม่) */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              ผลงานมาใหม่
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              แสดงวิดีโอที่เพิ่งส่งเข้าระบบและได้รับการเผยแพร่ล่าสุด
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
          >
            เข้าสู่คลังวิดีโอ
          </button>
        </div>

        {latestWorks.length === 0 ? (
          <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-10 text-center text-sm text-slate-600 dark:text-slate-400 shadow-sm dark:shadow-none">
            ยังไม่มีผลงานที่ได้รับการอนุมัติในขณะนี้
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {latestWorks.map((work) => (
              <WorkCard key={work.workId} work={work} onWatch={onWatch} onVote={onVote} compact />
            ))}
          </div>
        )}
      </section>

      {/* Dedicated 3-Mode Ranking Section at Bottom of HomePage */}
      <div className="pt-4 border-t border-slate-200 dark:border-white/10">
        <LeaderboardSection
          defaultYear={settings.currentAcademicYear}
          refreshSignal={refreshSignal}
          onWatch={onWatch}
          onVote={onVote}
          headingAs="h2"
          sectionId="home-leaderboard"
        />
      </div>
    </div>
  );
};

