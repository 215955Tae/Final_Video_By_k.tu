import React, { useCallback, useEffect, useState } from 'react';
import { Award, Film, Play, RefreshCw, ThumbsUp, Trophy } from 'lucide-react';
import { ClassLevel, HallOfFameResponse, PublicWork } from '../types';

export type RankingMode = 'yearly' | 'alltime' | 'grade';

interface LeaderboardSectionProps {
  defaultYear: string;
  refreshSignal: number;
  onWatch: (work: PublicWork) => void;
  onVote: (work: PublicWork) => void;
  headingAs?: 'h1' | 'h2';
  sectionId?: string;
}

const CLASS_LEVELS: ClassLevel[] = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];

interface PodiumTheme {
  label: string;
  medalText: string;
  containerClass: string;
  headerStripClass: string;
  badgeClass: string;
  scoreClass: string;
  barClass: string;
  orderClass: string;
  heightOffsetClass: string;
  icon: 'trophy' | 'award';
}

const PODIUM_THEMES: Record<1 | 2 | 3, PodiumTheme> = {
  1: {
    label: 'อันดับ 1 · Gold',
    medalText: 'แท่นรางวัลเหรียญทอง',
    containerClass:
      'bg-gradient-to-b from-amber-50/90 via-white to-white dark:from-amber-500/12 dark:via-[#0D1426] dark:to-[#0D1426] border-amber-400/70 dark:border-amber-400/45 shadow-md shadow-amber-500/10 dark:shadow-none',
    headerStripClass: 'bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500',
    badgeClass:
      'bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-slate-950 shadow-sm',
    scoreClass: 'text-amber-700 dark:text-amber-300',
    barClass: 'bg-gradient-to-r from-amber-400 to-yellow-500',
    orderClass: 'order-1 md:order-2',
    heightOffsetClass: 'md:mt-0',
    icon: 'trophy',
  },
  2: {
    label: 'อันดับ 2 · Silver',
    medalText: 'แท่นรางวัลเหรียญเงิน',
    containerClass:
      'bg-gradient-to-b from-slate-100/90 via-white to-white dark:from-slate-400/10 dark:via-[#0D1426] dark:to-[#0D1426] border-slate-300 dark:border-slate-400/35 shadow-sm dark:shadow-none',
    headerStripClass: 'bg-gradient-to-r from-slate-200 via-slate-300 to-slate-400',
    badgeClass:
      'bg-gradient-to-r from-slate-100 via-slate-200 to-slate-300 text-slate-950 shadow-sm',
    scoreClass: 'text-slate-700 dark:text-slate-200',
    barClass: 'bg-gradient-to-r from-slate-400 to-slate-500 dark:from-slate-300 dark:to-slate-400',
    orderClass: 'order-2 md:order-1',
    heightOffsetClass: 'md:mt-6',
    icon: 'award',
  },
  3: {
    label: 'อันดับ 3 · Bronze',
    medalText: 'แท่นรางวัลเหรียญทองแดง',
    containerClass:
      'bg-gradient-to-b from-orange-50/90 via-white to-white dark:from-orange-500/10 dark:via-[#0D1426] dark:to-[#0D1426] border-orange-300/80 dark:border-orange-500/35 shadow-sm dark:shadow-none',
    headerStripClass: 'bg-gradient-to-r from-orange-400 via-amber-600 to-amber-700',
    badgeClass:
      'bg-gradient-to-r from-orange-500 via-amber-600 to-amber-700 text-white shadow-sm',
    scoreClass: 'text-orange-700 dark:text-orange-300',
    barClass: 'bg-gradient-to-r from-orange-500 to-amber-600',
    orderClass: 'order-3 md:order-3',
    heightOffsetClass: 'md:mt-9',
    icon: 'award',
  },
};

function getVotes(work: PublicWork & { totalAllTimeVotes?: number }, mode: RankingMode): number {
  if (mode === 'alltime' && typeof work.totalAllTimeVotes === 'number') {
    return work.totalAllTimeVotes;
  }
  return work.voteCount || 0;
}

export const LeaderboardSection: React.FC<LeaderboardSectionProps> = ({
  defaultYear,
  refreshSignal,
  onWatch,
  onVote,
  headingAs = 'h2',
  sectionId,
}) => {
  const [mode, setMode] = useState<RankingMode>('yearly');
  const [selectedYear, setSelectedYear] = useState(defaultYear || '2569');
  const [selectedGrade, setSelectedGrade] = useState<ClassLevel>('ม.1');
  const [data, setData] = useState<HallOfFameResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (defaultYear) {
      setSelectedYear(defaultYear);
    }
  }, [defaultYear]);

  const fetchLeaderboard = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading((prev) => (data ? prev : true));
      }
      try {
        const res = await fetch(`/api/hall-of-fame?year=${encodeURIComponent(selectedYear)}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const text = await res.text();
        if (!text.trim().startsWith('{')) return;
        const json = JSON.parse(text) as HallOfFameResponse;
        setData(json);
      } catch {
        // ignore transient network failure during background sync
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedYear, data]
  );

  useEffect(() => {
    fetchLeaderboard(Boolean(data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear, refreshSignal]);

  // Real-time lightweight auto-refresh every 15 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      fetchLeaderboard(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [fetchLeaderboard]);

  // If current selected grade has 0 items while another grade has items, pick the first populated grade once when data arrives
  useEffect(() => {
    if (!data?.byClassLevel) return;
    const currentCount = data.byClassLevel[selectedGrade]?.items?.length || 0;
    if (currentCount === 0) {
      const firstPopulated = CLASS_LEVELS.find(
        (lvl) => (data.byClassLevel[lvl]?.items?.length || 0) > 0
      );
      if (firstPopulated && firstPopulated !== selectedGrade) {
        setSelectedGrade(firstPopulated);
      }
    }
    // only check when data reference updates on initial population
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.lastUpdated]);

  let currentItems: Array<PublicWork & { totalAllTimeVotes?: number }> = [];
  let scopeTotalVotes = 0;
  let scopeDescription = '';

  if (data) {
    if (mode === 'yearly') {
      currentItems = data.yearlyTop10 || [];
      scopeTotalVotes =
        typeof data.yearlyTotalVotes === 'number'
          ? data.yearlyTotalVotes
          : currentItems.reduce((sum, w) => sum + (w.voteCount || 0), 0);
      scopeDescription = `Top 10 ประจำปีการศึกษา ${selectedYear}`;
    } else if (mode === 'alltime') {
      currentItems = data.allTimeTop10 || [];
      scopeTotalVotes =
        typeof data.allTimeTotalVotes === 'number'
          ? data.allTimeTotalVotes
          : currentItems.reduce((sum, w) => sum + getVotes(w, 'alltime'), 0);
      scopeDescription = 'Top 10 ตลอดกาล (รวมคะแนนทุกปีการศึกษา)';
    } else {
      const gradeGroup = data.byClassLevel?.[selectedGrade];
      currentItems = gradeGroup?.items || [];
      scopeTotalVotes =
        typeof gradeGroup?.totalVotes === 'number'
          ? gradeGroup.totalVotes
          : currentItems.reduce((sum, w) => sum + (w.voteCount || 0), 0);
      scopeDescription = `Top 10 ระดับชั้น ${selectedGrade}`;
    }
  }

  const podiumTop3 = currentItems.slice(0, 3);
  const rest410 = currentItems.slice(3, 10);

  const formattedUpdatedTime = data?.lastUpdated
    ? new Date(data.lastUpdated).toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '';

  const HeadingTag = headingAs;

  return (
    <section id={sectionId} className="space-y-8">
      {/* Header & Real-time Meta */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <HeadingTag
            className={`font-display font-bold text-slate-900 dark:text-white text-balance ${
              headingAs === 'h1' ? 'text-3xl md:text-4xl' : 'text-2xl md:text-3xl'
            }`}
          >
            จัดอันดับผลงานยอดนิยม (Top 10)
          </HeadingTag>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {scopeDescription || 'จัดอันดับผลงานจากคะแนนโหวตจริง'} · กดที่ชื่อผลงานเพื่อเปิดรับชมวิดีโอได้ทันที
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {formattedUpdatedTime && (
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              อัปเดตคะแนนเรียลไทม์ ({formattedUpdatedTime})
            </span>
          )}
          <button
            type="button"
            onClick={() => fetchLeaderboard(true)}
            disabled={refreshing}
            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap shadow-sm dark:shadow-none transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'กำลังอัปเดต...' : 'รีเฟรชคะแนน'}</span>
          </button>
        </div>
      </div>

      {/* 3-Mode Ranking Selector + Sub-Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="เลือกรูปแบบการจัดอันดับ"
          className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 shadow-sm dark:shadow-none w-fit"
        >
          {[
            { key: 'yearly' as RankingMode, label: '1. Top 10 ประจำปี' },
            { key: 'alltime' as RankingMode, label: '2. Top 10 ตลอดกาล' },
            { key: 'grade' as RankingMode, label: '3. Top 10 แยกตามระดับชั้น' },
          ].map((tabItem) => (
            <button
              key={tabItem.key}
              role="tab"
              type="button"
              aria-selected={mode === tabItem.key}
              onClick={() => setMode(tabItem.key)}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === tabItem.key
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              {tabItem.label}
            </button>
          ))}
        </div>

        {/* Mode-specific controls */}
        {mode === 'yearly' && (
          <div className="shrink-0">
            <label htmlFor={`lb-year-${sectionId || 'main'}`} className="sr-only">
              เลือกปีการศึกษา
            </label>
            <select
              id={`lb-year-${sectionId || 'main'}`}
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/15 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500 shadow-sm dark:shadow-none"
            >
              {(data?.availableYears || [selectedYear]).map((y) => (
                <option key={y} value={y}>
                  ปีการศึกษา {y}
                </option>
              ))}
            </select>
          </div>
        )}

        {mode === 'grade' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {CLASS_LEVELS.map((level) => {
              const count = data?.byClassLevel?.[level]?.items?.length || 0;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => setSelectedGrade(level)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                    selectedGrade === level
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:text-white dark:border-blue-500'
                      : 'bg-white dark:bg-[#0D1426] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  {level}
                  {data ? ` (${count})` : ''}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Content */}
      {loading && !data ? (
        <div className="h-80 bg-slate-200 dark:bg-[#0D1426] rounded-2xl animate-pulse" />
      ) : currentItems.length === 0 ? (
        <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-10 text-center space-y-2 shadow-sm dark:shadow-none">
          <Trophy className="w-8 h-8 text-amber-500/70 mx-auto" />
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            ยังไม่มีผลงานที่ได้รับการอนุมัติในหมวดนี้
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {mode === 'yearly'
              ? `ยังไม่มีผลงานที่เผยแพร่ในปีการศึกษา ${selectedYear}`
              : mode === 'grade'
              ? `ยังไม่มีผลงานที่เผยแพร่ในระดับชั้น ${selectedGrade}`
              : 'เมื่อมีผลงานที่ผ่านการอนุมัติและได้รับโหวต อันดับ 1–10 พร้อมแท่นรางวัลจะแสดงที่นี่ทันที'}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Podium Top 1-3 (Gold / Silver / Bronze) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
            {podiumTop3.map((work, idx) => {
              const rank = (idx + 1) as 1 | 2 | 3;
              const theme = PODIUM_THEMES[rank];
              const votes = getVotes(work, mode);
              const percentage = scopeTotalVotes > 0 ? (votes / scopeTotalVotes) * 100 : 0;

              return (
                <article
                  key={`${mode}-${work.workId}`}
                  className={`rounded-2xl border overflow-hidden flex flex-col transition-transform duration-150 ${theme.containerClass} ${theme.orderClass} ${theme.heightOffsetClass}`}
                >
                  <div className={`h-2 w-full ${theme.headerStripClass}`} aria-hidden="true" />

                  <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold ${theme.badgeClass}`}
                        >
                          {theme.icon === 'trophy' ? (
                            <Trophy className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Award className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{theme.label}</span>
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {theme.medalText}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onWatch(work)}
                        className="group relative aspect-video w-full rounded-xl overflow-hidden bg-slate-900 block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        aria-label={`รับชมวิดีโอ ${work.workTitle}`}
                      >
                        {work.thumbnailUrl ? (
                          <img
                            src={work.thumbnailUrl}
                            alt={work.workTitle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-slate-900 text-blue-400">
                            <Film className="w-8 h-8" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                        <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <span className="w-11 h-11 rounded-full bg-blue-600/90 text-white flex items-center justify-center shadow-lg">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </span>
                        </span>
                        <span className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-slate-100">
                          <span>
                            {work.classLevel} / {work.room}
                          </span>
                          <span className="tabular-nums">ปี {work.academicYear}</span>
                        </span>
                      </button>

                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => onWatch(work)}
                          className="text-left font-display text-lg font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-4 line-clamp-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                        >
                          {work.workTitle}
                        </button>
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                          {work.studentName}
                          {work.members && work.members !== work.studentName
                            ? ` · ทีม ${work.members}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {/* Vote Score & Percentage */}
                    <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-white/10">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <span className={`text-2xl font-bold tabular-nums ${theme.scoreClass}`}>
                            {votes.toLocaleString()}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 ml-1.5">
                            คะแนนโหวต
                          </span>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                          {percentage.toFixed(1)}%
                        </span>
                      </div>

                      <div
                        className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden"
                        aria-label={`สัดส่วนคะแนน ${percentage.toFixed(1)} เปอร์เซ็นต์`}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${theme.barClass}`}
                          style={{ width: `${Math.min(100, Math.max(votes > 0 ? 4 : 0, percentage))}%` }}
                        />
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onWatch(work)}
                          className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>รับชมวิดีโอ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onVote(work)}
                          className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>โหวต</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Ranks #4 - #10 */}
          {rest410.length > 0 && (
            <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl divide-y divide-slate-200 dark:divide-white/10 shadow-sm dark:shadow-none overflow-hidden">
              {rest410.map((work, idx) => {
                const rank = idx + 4;
                const votes = getVotes(work, mode);
                const percentage = scopeTotalVotes > 0 ? (votes / scopeTotalVotes) * 100 : 0;

                return (
                  <div
                    key={`${mode}-row-${work.workId}`}
                    className="p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <span className="tabular-nums text-base font-bold text-slate-500 dark:text-slate-400 w-9 shrink-0">
                        #{rank}
                      </span>

                      <button
                        type="button"
                        onClick={() => onWatch(work)}
                        className="w-20 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0 hidden sm:block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        aria-label={`เปิดรับชม ${work.workTitle}`}
                      >
                        {work.thumbnailUrl ? (
                          <img
                            src={work.thumbnailUrl}
                            alt={work.workTitle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Film className="w-4 h-4 text-blue-400" />
                          </div>
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onWatch(work)}
                          className="text-left text-sm md:text-base font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 hover:underline underline-offset-4 truncate max-w-full block transition-colors"
                        >
                          {work.workTitle}
                        </button>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {work.studentName} · {work.classLevel} / {work.room} · ปีการศึกษา {work.academicYear}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0">
                      <div className="min-w-[130px] text-left sm:text-right">
                        <div className="flex sm:justify-end items-baseline gap-2">
                          <span className="tabular-nums text-sm md:text-base font-bold text-blue-600 dark:text-blue-400">
                            {votes.toLocaleString()} โหวต
                          </span>
                          <span className="tabular-nums text-xs font-medium text-slate-500 dark:text-slate-400">
                            ({percentage.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="w-full sm:w-32 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden mt-1.5 sm:ml-auto">
                          <div
                            className="h-full rounded-full bg-blue-600 dark:bg-blue-400 transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.max(votes > 0 ? 4 : 0, percentage))}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onWatch(work)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>รับชม</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onVote(work)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 whitespace-nowrap"
                        >
                          โหวต
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
