import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ThumbsUp, X } from 'lucide-react';
import { PublicWork } from '../types';

interface VoteModalProps {
  work: PublicWork | null;
  voteOpen: boolean;
  onClose: () => void;
  onVoteSuccess: (workId: string, newVoteCount: number, message: string) => void;
}

export const VoteModal: React.FC<VoteModalProps> = ({
  work,
  voteOpen,
  onClose,
  onVoteSuccess,
}) => {
  const [studentId, setStudentId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!work) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanId = studentId.trim();
    if (!cleanId) {
      setErrorMsg('กรุณากรอกรหัสนักเรียน');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: cleanId, workId: work.workId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'ไม่สามารถบันทึกคะแนนโหวตได้');
      } else {
        setStudentId('');
        onVoteSuccess(data.workId, data.voteCount, data.message);
        onClose();
      }
    } catch {
      setErrorMsg('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vote-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/70 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/15 rounded-2xl p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="vote-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">
              ยืนยันสิทธิ์โหวตผลงาน
            </h2>
            <p className="text-sm text-blue-600 dark:text-blue-400 font-medium mt-1">{work.workTitle}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {work.studentName} · ปีการศึกษา {work.academicYear}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="ปิดหน้าต่างโหวต"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!voteOpen ? (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/30 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>ขณะนี้ผู้ดูแลระบบปิดรับการโหวตชั่วคราว</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>
                รหัสนักเรียน 1 คน มีสิทธิ์โหวตได้ 1 ครั้งต่อปีการศึกษา (ตรวจสอบสิทธิ์และป้องกันการโหวตซ้ำที่ฝั่งเซิร์ฟเวอร์)
              </span>
            </div>

            <div>
              <label htmlFor="vote-student-id-input" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                รหัสนักเรียน
              </label>
              <input
                id="vote-student-id-input"
                type="text"
                required
                autoFocus
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="กรอกรหัส 5 หลัก ตั้งแต่ 10000 – 50000"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-60 flex items-center gap-2"
              >
                <ThumbsUp className="w-4 h-4" />
                <span>{submitting ? 'กำลังบันทึก...' : 'ยืนยันการโหวต'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
