import React, { useState } from 'react';
import { Film, Play, ThumbsUp } from 'lucide-react';
import { PublicWork } from '../types';

interface WorkCardProps {
  work: PublicWork;
  onWatch: (work: PublicWork) => void;
  onVote: (work: PublicWork) => void;
  compact?: boolean;
}

export const WorkCard: React.FC<WorkCardProps> = ({ work, onWatch, onVote, compact = false }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <article className="group bg-[#0D1426] border border-white/10 rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:border-blue-500/40 hover:-translate-y-0.5">
      <button
        type="button"
        onClick={() => onWatch(work)}
        className="relative aspect-[4/3] w-full bg-[#070B16] overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
        aria-label={`รับชมผลงาน ${work.workTitle}`}
      >
        {!imgError && work.thumbnailUrl ? (
          <img
            src={work.thumbnailUrl}
            alt={work.workTitle}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0D1426] via-[#121D3B] to-[#0A0F1F] p-4 text-center">
            <Film className="w-8 h-8 text-blue-400/70" />
            <span className="text-xs text-slate-400 line-clamp-2">{work.workTitle}</span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150">
          <span className="w-12 h-12 rounded-full bg-blue-600/90 text-white flex items-center justify-center shadow-lg">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </span>
        </div>

        <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2 text-xs text-slate-200">
          <span className="truncate">
            {work.classLevel} / {work.room} · ปี {work.academicYear}
          </span>
          <span className="tabular-nums font-semibold text-blue-300 shrink-0">
            {work.voteCount.toLocaleString()} โหวต
          </span>
        </div>
      </button>

      <div className={`flex-1 flex flex-col justify-between gap-4 ${compact ? 'p-4' : 'p-5'}`}>
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-white line-clamp-2 leading-snug">
            {work.workTitle}
          </h3>
          <p className="text-xs text-slate-400 truncate">
            {work.studentName}
            {work.members && work.members !== work.studentName ? ` · ทีม ${work.members}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onWatch(work)}
            className="flex-1 min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-slate-200 bg-white/5 border border-white/10 hover:bg-white/10 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>รับชม</span>
          </button>
          <button
            type="button"
            onClick={() => onVote(work)}
            className="flex-1 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>โหวต</span>
          </button>
        </div>
      </div>
    </article>
  );
};
