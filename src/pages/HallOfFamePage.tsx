import React, { useEffect, useState } from 'react';
import { Award, Play, ThumbsUp, Trophy } from 'lucide-react';
import { HallOfFameResponse, PublicWork } from '../types';

interface HallOfFamePageProps {
  defaultYear: string;
  refreshSignal: number;
  onWatch: (work: PublicWork) => void;
  onVote: (work: PublicWork) => void;
}

export const HallOfFamePage: React.FC<HallOfFamePageProps> = ({
  defaultYear,
  refreshSignal,
  onWatch,
  onVote,
}) => {
  const [selectedYear, setSelectedYear] = useState(defaultYear || '2569');
  const [data, setData] = useState<HallOfFameResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (defaultYear) {
      setSelectedYear(defaultYear);
    }
  }, [defaultYear]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/hall-of-fame?year=${encodeURIComponent(selectedYear)}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const text = await res.text();
        return text.trim().startsWith('{') ? (JSON.parse(text) as HallOfFameResponse) : null;
      })
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => {
        // ignore transient network error
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedYear, refreshSignal]);

  const yearlyTop10 = data?.yearlyTop10 || [];
  const allTimeTop10 = data?.allTimeTop10 || [];
  const rank1 = yearlyTop10[0];
  const podium23 = yearlyTop10.slice(1, 3);
  const list410 = yearlyTop10.slice(3, 10);

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-16">
      {/* Section 1: Yearly Top 10 */}
      <section className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-slate-900 dark:text-white">
              หอเกียรติยศ (Yearly Top 10)
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              จัดอันดับ 10 ผลงานที่ได้คะแนนโหวตสูงสุดจริงจากฐานข้อมูลแยกตามปีการศึกษา
            </p>
          </div>

          <div className="shrink-0">
            <label htmlFor="hof-year-select" className="sr-only">
              เลือกปีการศึกษา
            </label>
            <select
              id="hof-year-select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-[#0D1426] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500 shadow-sm dark:shadow-none"
            >
              {(data?.availableYears || [selectedYear]).map((y) => (
                <option key={y} value={y}>
                  ปีการศึกษา {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="h-80 bg-slate-200 dark:bg-[#0D1426] rounded-2xl animate-pulse" />
        ) : yearlyTop10.length === 0 ? (
          <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-10 text-center text-sm text-slate-600 dark:text-slate-400 shadow-sm dark:shadow-none">
            ยังไม่มีผลงานที่ได้รับการอนุมัติในปีการศึกษา {selectedYear}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Rank #1 Hero Card */}
            {rank1 && (
              <div className="bg-gradient-to-br from-amber-50/80 via-white to-blue-50/60 dark:from-[#0E1730] dark:via-[#0D1426] dark:to-[#0A1020] border border-amber-400/50 dark:border-amber-400/35 rounded-2xl p-5 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-sm dark:shadow-none">
                <div className="lg:col-span-6 aspect-video rounded-xl overflow-hidden bg-black relative">
                  <img
                    src={rank1.thumbnailUrl}
                    alt={rank1.workTitle}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                </div>

                <div className="lg:col-span-6 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-400">
                    <Trophy className="w-4 h-4" />
                    <span>อันดับ 1 ประจำปีการศึกษา {rank1.academicYear}</span>
                  </div>
                  <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white text-balance">
                    {rank1.workTitle}
                  </h2>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    {rank1.studentName} · {rank1.classLevel} / {rank1.room}
                    {rank1.members && rank1.members !== rank1.studentName ? ` · ทีม ${rank1.members}` : ''}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">{rank1.description}</p>
                  <div className="text-3xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                    {rank1.voteCount.toLocaleString()} คะแนนโหวต
                  </div>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onWatch(rank1)}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 flex items-center gap-2"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>รับชมวิดีโอ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onVote(rank1)}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2"
                    >
                      <ThumbsUp className="w-4 h-4" />
                      <span>โหวตผลงานนี้</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Rank #2 & #3 Podium Cards */}
            {podium23.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {podium23.map((work, idx) => {
                  const rank = idx + 2;
                  return (
                    <div
                      key={work.workId}
                      className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 flex flex-col justify-between gap-5 shadow-sm dark:shadow-none"
                    >
                      <div className="flex items-start gap-4">
                        <div className="w-28 aspect-[4/3] rounded-xl overflow-hidden bg-black shrink-0">
                          <img
                            src={work.thumbnailUrl}
                            alt={work.workTitle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                            <Award className="w-3.5 h-3.5" />
                            <span>อันดับ {rank} · Podium</span>
                          </div>
                          <h3 className="text-lg font-bold text-slate-900 dark:text-white line-clamp-2">
                            {work.workTitle}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {work.studentName} · {work.classLevel} / {work.room}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-white/10">
                        <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                          {work.voteCount.toLocaleString()} โหวต
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => onWatch(work)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center gap-1.5"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>รับชมวิดีโอ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onVote(work)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500"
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

            {/* Rank #4 - #10 Ranking List */}
            {list410.length > 0 && (
              <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl divide-y divide-slate-200 dark:divide-white/10 shadow-sm dark:shadow-none">
                {list410.map((work, idx) => (
                  <div
                    key={work.workId}
                    className="p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="tabular-nums text-base font-bold text-slate-500 dark:text-slate-400 w-8 shrink-0">
                        #{idx + 4}
                      </span>
                      <div className="min-w-0">
                        <h4 className="text-sm md:text-base font-semibold text-slate-900 dark:text-white truncate">
                          {work.workTitle}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {work.studentName} · {work.classLevel} / {work.room}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <span className="tabular-nums text-sm font-semibold text-blue-600 dark:text-blue-400">
                        {work.voteCount.toLocaleString()} โหวต
                      </span>
                      <button
                        type="button"
                        onClick={() => onWatch(work)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>รับชมวิดีโอ</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 2: All-Time Top 10 */}
      <section className="space-y-6">
        <div>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
            ALL-TIME TOP 10 (ตลอดกาล)
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            รวบรวมคะแนนโหวตจริงจากทุกปีการศึกษาของโรงเรียน
          </p>
        </div>

        <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl divide-y divide-slate-200 dark:divide-white/10 shadow-sm dark:shadow-none">
          {allTimeTop10.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600 dark:text-slate-400">ยังไม่มีข้อมูลผลงาน</div>
          ) : (
            allTimeTop10.map((work, idx) => (
              <div
                key={work.workId}
                className="p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span
                    className={`tabular-nums text-lg font-bold w-8 shrink-0 ${
                      idx === 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : idx < 3
                        ? 'text-violet-600 dark:text-violet-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm md:text-base font-semibold text-slate-900 dark:text-white truncate">
                      {work.workTitle}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      ปีการศึกษา {work.academicYear} · {work.studentName} · {work.classLevel} / {work.room}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <span className="tabular-nums text-sm md:text-base font-bold text-slate-900 dark:text-white">
                    {work.totalAllTimeVotes.toLocaleString()} โหวต
                  </span>
                  <button
                    type="button"
                    onClick={() => onWatch(work)}
                    className="min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>รับชมวิดีโอ</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
