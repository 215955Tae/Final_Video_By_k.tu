import React from 'react';
import { AlertCircle, ArrowRight, ExternalLink, Play, RefreshCw, ThumbsUp, Trophy } from 'lucide-react';
import { DashboardResponse, PublicWork } from '../types';
import { WorkCard } from '../components/WorkCard';
import { PageKey } from '../components/Navbar';

interface HomePageProps {
  data: DashboardResponse | null;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onNavigate: (page: PageKey) => void;
  onWatch: (work: PublicWork) => void;
  onVote: (work: PublicWork) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  data,
  loading,
  error,
  onRetry,
  onNavigate,
  onWatch,
  onVote,
}) => {
  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 space-y-12 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 h-80 bg-[#0D1426] rounded-2xl" />
          <div className="lg:col-span-6 h-80 bg-[#0D1426] rounded-2xl" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-[#0D1426] rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-2xl mx-auto px-4 md:px-8 py-16">
        <div className="bg-[#0D1426] border border-white/15 rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-xl font-bold text-white">ไม่สามารถโหลดข้อมูลหน้าแรกได้</h2>
            <p className="text-sm text-slate-300">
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
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium text-slate-200 bg-white/5 border border-white/15 hover:bg-white/10 flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>รีเฟรชหน้าเว็บทั้งหมด</span>
            </button>
            <a
              href={typeof window !== 'undefined' ? window.location.href : '/'}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium text-slate-200 bg-white/5 border border-white/15 hover:bg-white/10 flex items-center gap-2"
            >
              <span>เปิดหน้าเว็บในแท็บใหม่</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  const { stats, settings, popularWorks, latestWorks, yearlyTop10 } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-14">
      {/* Split-Screen Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-5 py-2">
          <p className="text-sm font-medium text-blue-400">
            กิจกรรมการประกวดวิดีโอนักเรียน · ปีการศึกษา {stats.currentYear}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.15] tracking-tight text-balance">
            พื้นที่จัดแสดงผลงานวิดีโอสร้างสรรค์ของนักเรียน
          </h1>
          <p className="text-slate-300 text-base leading-relaxed max-w-xl">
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
              className="min-h-[44px] text-sm font-medium text-slate-300 hover:text-white transition-colors underline underline-offset-4 decoration-white/25 whitespace-nowrap"
            >
              สำรวจคลังผลงานทั้งหมด
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/10 bg-[#0D1426] min-h-[280px] lg:min-h-[380px]">
          <img
            src="/src/assets/images/hero_cinema_showcase_1795749966702.jpg"
            alt="นักเรียนกำลังถ่ายทำภาพยนตร์สั้นในสตูดิโอ"
            referrerPolicy="no-referrer"
            className="w-full h-full lg:h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060914]/90 via-[#060914]/25 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-blue-300 font-medium">
                {settings.submitOpen ? 'เปิดรับผลงานถึงสิ้นภาคเรียน' : 'ปิดรับการส่งผลงานชั่วคราว'}
              </p>
              <p className="text-base font-semibold text-white mt-0.5">
                {settings.siteName} · ปีการศึกษา {stats.currentYear}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('halloffame')}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 backdrop-blur-sm text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors"
            >
              ดู Top 10
            </button>
          </div>
        </div>
      </section>

      {/* Full-width 4-Column KPI Strip directly below hero split */}
      <section
        aria-label="สถิติภาพรวมกิจกรรม"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-[#0D1426] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-slate-400">จำนวนผลงานทั้งหมด</p>
          <p className="text-2xl md:text-3xl font-bold text-white tabular-nums mt-1.5">
            {stats.totalWorks.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">ผลงานที่ผ่านการอนุมัติ</p>
        </div>

        <div className="bg-[#0D1426] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-slate-400">ผู้เข้าร่วมส่งผลงาน</p>
          <p className="text-2xl md:text-3xl font-bold text-white tabular-nums mt-1.5">
            {stats.totalCreators.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">ผู้สร้างและทีมผลิต</p>
        </div>

        <div className="bg-[#0D1426] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-slate-400">จำนวนคะแนนโหวตทั้งหมด</p>
          <p className="text-2xl md:text-3xl font-bold text-blue-400 tabular-nums mt-1.5">
            {stats.totalVotes.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">นับคะแนนจริงจากฐานข้อมูล</p>
        </div>

        <div className="bg-[#0D1426] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-slate-400">ปีการศึกษาปัจจุบัน</p>
          <p className="text-2xl md:text-3xl font-bold text-violet-400 tabular-nums mt-1.5">
            {stats.currentYear}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {settings.voteOpen ? 'เปิดระบบโหวตตามปกติ' : 'ปิดระบบโหวตชั่วคราว'}
          </p>
        </div>
      </section>

      {/* Popular Works */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-white">
              ผลงานที่ได้รับความนิยม
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              วิดีโอที่ได้รับคะแนนโหวตสูงสุดจากผู้ชมในคลังผลงาน
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className="text-sm font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
          >
            ดูทั้งหมด
          </button>
        </div>

        {popularWorks.length === 0 ? (
          <div className="bg-[#0D1426] border border-white/10 rounded-2xl p-10 text-center text-sm text-slate-400">
            ยังไม่มีผลงานที่ได้รับการอนุมัติในขณะนี้
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {popularWorks.map((work) => (
              <WorkCard key={work.workId} work={work} onWatch={onWatch} onVote={onVote} />
            ))}
          </div>
        )}
      </section>

      {/* Latest Works */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-white">
              ผลงานล่าสุด
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              ผลงานวิดีโอใหม่ที่เพิ่งได้รับการเผยแพร่เข้าสู่ระบบ
            </p>
          </div>
        </div>

        {latestWorks.length === 0 ? (
          <div className="bg-[#0D1426] border border-white/10 rounded-2xl p-10 text-center text-sm text-slate-400">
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

      {/* Current Year Top 10 */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-white">
              TOP 10 ประจำปีการศึกษา {stats.currentYear}
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              อัปเดตอันดับแบบเรียลไทม์จากคะแนนโหวตจริงในฐานข้อมูล
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('halloffame')}
            className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-slate-200 bg-white/5 border border-white/10 hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span>หอเกียรติยศเต็มรูปแบบ</span>
          </button>
        </div>

        <div className="bg-[#0D1426] border border-white/10 rounded-2xl divide-y divide-white/10">
          {yearlyTop10.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              ยังไม่มีผลงานในปีการศึกษา {stats.currentYear}
            </div>
          ) : (
            yearlyTop10.map((work, index) => (
              <div
                key={work.workId}
                className="p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span
                    className={`tabular-nums text-lg font-bold w-8 shrink-0 ${
                      index === 0
                        ? 'text-amber-400'
                        : index === 1
                        ? 'text-slate-200'
                        : index === 2
                        ? 'text-amber-600'
                        : 'text-slate-500'
                    }`}
                  >
                    #{index + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm md:text-base font-semibold text-white truncate">
                      {work.workTitle}
                    </h3>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {work.studentName} · {work.classLevel} / {work.room}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span className="tabular-nums text-sm font-semibold text-blue-400 px-2">
                    {work.voteCount.toLocaleString()} โหวต
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onWatch(work)}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-white/5 border border-white/10 hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>รับชม</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onVote(work)}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>โหวต</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
