import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { PublicSettings, PublicWork } from '../types';
import { WorkCard } from '../components/WorkCard';

interface GalleryPageProps {
  settings: PublicSettings | null;
  refreshSignal: number;
  onWatch: (work: PublicWork) => void;
  onVote: (work: PublicWork) => void;
}

export const GalleryPage: React.FC<GalleryPageProps> = ({
  settings,
  refreshSignal,
  onWatch,
  onVote,
}) => {
  const [search, setSearch] = useState('');
  const [academicYear, setAcademicYear] = useState('ALL');
  const [classLevel, setClassLevel] = useState('ALL');
  const [room, setRoom] = useState('ALL');
  const [sort, setSort] = useState<'latest' | 'votes'>('latest');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<PublicWork[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [roomsList, setRoomsList] = useState<string[]>(settings?.availableRooms || []);
  const [yearsList, setYearsList] = useState<string[]>(settings?.availableYears || []);

  const fetchWorks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search,
        academicYear,
        classLevel,
        room,
        sort,
        page: String(page),
        limit: '9',
      });
      const res = await fetch(`/api/works?${params.toString()}`, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const text = await res.text();
      if (!text.trim().startsWith('{')) return;
      const data = JSON.parse(text);
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
      if (data.settings) {
        setRoomsList(data.settings.availableRooms || []);
        setYearsList(data.settings.availableYears || []);
      }
    } catch {
      // ignore transient network error
    } finally {
      setLoading(false);
    }
  }, [search, academicYear, classLevel, room, sort, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchWorks();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchWorks, refreshSignal]);

  const handleReset = () => {
    setSearch('');
    setAcademicYear('ALL');
    setClassLevel('ALL');
    setRoom('ALL');
    setSort('latest');
    setPage(1);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">คลังผลงานทั้งหมด</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            รวบรวมผลงานที่ได้รับการอนุมัติ · พบทั้งหมด{' '}
            <span className="tabular-nums text-slate-900 dark:text-white font-semibold">{total.toLocaleString()}</span> ผลงาน
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shadow-sm dark:shadow-none"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>ล้างตัวกรอง</span>
        </button>
      </div>

      {/* Multi-Condition Simultaneous Filters */}
      <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 shadow-sm dark:shadow-none">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="ค้นหาชื่อผลงาน หรือชื่อผู้สร้าง..."
            aria-label="ค้นหาชื่อผลงานหรือผู้สร้าง"
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        <select
          aria-label="เลือกปีการศึกษา"
          value={academicYear}
          onChange={(e) => {
            setAcademicYear(e.target.value);
            setPage(1);
          }}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500"
        >
          <option value="ALL">ทุกปีการศึกษา</option>
          {yearsList.map((y) => (
            <option key={y} value={y}>
              ปีการศึกษา {y}
            </option>
          ))}
        </select>

        <select
          aria-label="เลือกระดับชั้น"
          value={classLevel}
          onChange={(e) => {
            setClassLevel(e.target.value);
            setPage(1);
          }}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500"
        >
          <option value="ALL">ทุกระดับชั้น</option>
          {['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="เลือกห้องเรียน"
          value={room}
          onChange={(e) => {
            setRoom(e.target.value);
            setPage(1);
          }}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500"
        >
          <option value="ALL">ทุกห้องเรียน</option>
          {roomsList.map((r) => (
            <option key={r} value={r}>
              ห้อง {r}
            </option>
          ))}
        </select>

        <select
          aria-label="เรียงลำดับ"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as 'latest' | 'votes');
            setPage(1);
          }}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500"
        >
          <option value="latest">เรียงตามผลงานล่าสุด</option>
          <option value="votes">เรียงตามคะแนนโหวตสูงสุด</option>
        </select>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-80 bg-slate-200 dark:bg-[#0D1426] rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-12 text-center space-y-2 shadow-sm dark:shadow-none">
          <p className="text-base font-medium text-slate-900 dark:text-white">ไม่พบผลงานที่ตรงกับเงื่อนไขการค้นหา</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">ลองปรับเปลี่ยนคำค้นหาหรือตัวกรองใหม่อีกครั้ง</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((work) => (
            <WorkCard key={work.workId} work={work} onWatch={onWatch} onVote={onVote} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPage(p)}
              className={`min-h-[40px] min-w-[40px] px-3 rounded-xl text-sm font-medium tabular-nums transition-colors ${
                p === page
                  ? 'bg-blue-600 text-white'
                  : 'bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
