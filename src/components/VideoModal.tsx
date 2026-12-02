import React, { useEffect } from 'react';
import { ThumbsUp, X } from 'lucide-react';
import { PublicWork } from '../types';

interface VideoModalProps {
  work: PublicWork | null;
  onClose: () => void;
  onVote: (work: PublicWork) => void;
}

export const VideoModal: React.FC<VideoModalProps> = ({ work, onClose, onVote }) => {
  useEffect(() => {
    if (!work) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [work, onClose]);

  if (!work) return null;

  const isDriveEmbed = work.videoUrl.includes('drive.google.com');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/70 dark:bg-black/85 backdrop-blur-md flex items-center justify-center p-3 md:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="min-w-0">
            <h2 id="video-modal-title" className="text-lg md:text-xl font-bold text-slate-900 dark:text-white truncate">
              {work.workTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {work.studentName} · {work.classLevel} / {work.room} · ปีการศึกษา {work.academicYear} ·{' '}
              <span className="tabular-nums text-blue-600 dark:text-blue-400 font-semibold">
                {work.voteCount.toLocaleString()} โหวต
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างวิดีโอ"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="aspect-video w-full bg-black">
          {isDriveEmbed ? (
            <iframe
              src={work.videoUrl}
              title={work.workTitle}
              className="w-full h-full border-0"
              allow="autoplay; fullscreen"
              allowFullScreen
            />
          ) : (
            <video
              key={work.workId}
              src={work.videoUrl}
              poster={work.thumbnailUrl || undefined}
              controls
              autoPlay
              playsInline
              className="w-full h-full bg-black"
            />
          )}
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{work.description}</p>
            {work.members && (
              <p className="text-xs text-slate-500 dark:text-slate-400">สมาชิกผู้สร้าง: {work.members}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onVote(work);
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
          >
            <ThumbsUp className="w-4 h-4" />
            <span>โหวตผลงานนี้</span>
          </button>
        </div>
      </div>
    </div>
  );
};
