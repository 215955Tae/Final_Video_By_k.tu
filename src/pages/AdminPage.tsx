import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FolderOpen,
  Link2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AdminSettings,
  AdminWork,
  ClassLevel,
  GasDeliverableFile,
  StudentRecord,
  VoteRecord,
} from '../types';

interface AdminPageProps {
  token: string | null;
  onSetToken: (token: string | null) => void;
  onSuccessToast: (msg: string) => void;
  onErrorToast: (msg: string) => void;
  onDataChanged: () => void;
}

type AdminTab = 'overview' | 'works' | 'students' | 'votes' | 'settings' | 'gas';

interface OverviewData {
  works: AdminWork[];
  students: StudentRecord[];
  votes: VoteRecord[];
  settings: AdminSettings;
  stats: {
    totalWorks: number;
    pendingWorks: number;
    approvedWorks: number;
    rejectedWorks: number;
    totalStudents: number;
    activeStudents?: number;
    uniqueCreators?: number;
    totalVotes: number;
    totalViews?: number;
  };
  runtimeInfo?: {
    isServerless: boolean;
    hasEnvGasUrl: boolean;
  };
}

export const AdminPage: React.FC<AdminPageProps> = ({
  token,
  onSetToken,
  onSuccessToast,
  onErrorToast,
  onDataChanged,
}) => {
  const [authStatus, setAuthStatus] = useState<{
    configuredByEnv: boolean;
    hasClaimedPassword: boolean;
    authenticated: boolean;
  } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [overviewYear, setOverviewYear] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Approved' | 'Rejected'>('ALL');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Edit Work Modal
  const [editingWork, setEditingWork] = useState<AdminWork | null>(null);
  const [updatingWorkId, setUpdatingWorkId] = useState<string | null>(null);
  const [confirmClearAllWorks, setConfirmClearAllWorks] = useState(false);
  const [clearingAllWorks, setClearingAllWorks] = useState(false);

  // Vote Management
  const [voteFilter, setVoteFilter] = useState<'ALL' | 'Valid' | 'Void'>('ALL');
  const [voteSearch, setVoteSearch] = useState('');
  const [updatingVoteId, setUpdatingVoteId] = useState<string | null>(null);
  const [confirmDeleteVoteId, setConfirmDeleteVoteId] = useState<string | null>(null);
  const [confirmClearAllVotes, setConfirmClearAllVotes] = useState(false);
  const [clearingAllVotes, setClearingAllVotes] = useState(false);

  // Student Form
  const [newSid, setNewSid] = useState('');
  const [newSname, setNewSname] = useState('');
  const [newSclass, setNewSclass] = useState<ClassLevel>('ม.3');
  const [newSroom, setNewSroom] = useState('M3.1');
  const [newSyear, setNewSyear] = useState('2569');
  const [csvText, setCsvText] = useState('');

  // Settings Form
  const [settingsForm, setSettingsForm] = useState<AdminSettings | null>(null);
  const [gasTesting, setGasTesting] = useState(false);
  const [gasSyncing, setGasSyncing] = useState(false);
  const [gasTestResult, setGasTestResult] = useState<{
    ok: boolean;
    message: string;
    spreadsheetUrl?: string;
  } | null>(null);

  // GAS Export Files
  const [gasFiles, setGasFiles] = useState<GasDeliverableFile[]>([]);
  const [selectedGasFile, setSelectedGasFile] = useState<string>('Code.gs');

  const checkAuthStatus = useCallback(async () => {
    const res = await fetch('/api/admin/auth-status', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const data = await res.json();
    setAuthStatus(data);
    if (token && !data.authenticated) {
      onSetToken(null);
    }
  }, [token, onSetToken]);

  const loadOverview = useCallback(async () => {
    if (!token) return;
    setLoadingOverview(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onSetToken(null);
        return;
      }
      const data: OverviewData = await res.json();
      setOverview(data);
      setSettingsForm(data.settings);
    } finally {
      setLoadingOverview(false);
    }
  }, [token, onSetToken]);

  const loadGasFiles = useCallback(async () => {
    const res = await fetch('/api/gas/files');
    const data = await res.json();
    setGasFiles(data.files || []);
  }, []);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  useEffect(() => {
    if (token) {
      loadOverview();
      loadGasFiles();
    }
  }, [token, loadOverview, loadGasFiles]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    setAuthLoading(true);
    try {
      const isFirstRun = authStatus && !authStatus.configuredByEnv && !authStatus.hasClaimedPassword;
      const endpoint = isFirstRun ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        onErrorToast(data.error || 'เข้าสู่ระบบไม่สำเร็จ');
      } else {
        onSetToken(data.token);
        setPasswordInput('');
        onSuccessToast(isFirstRun ? 'ตั้งค่ารหัสผ่านผู้ดูแลระบบเรียบร้อยแล้ว' : 'เข้าสู่ระบบผู้ดูแลระบบสำเร็จ');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdateStatus = async (workId: string, status: 'Approved' | 'Rejected' | 'Pending') => {
    if (!token || updatingWorkId) return;
    setUpdatingWorkId(workId);
    try {
      const url = `/api/admin/works/${encodeURIComponent(workId)}/status`;
      let res = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (res.status === 403 || res.status === 405) {
        res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status }),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onSuccessToast(`อัปเดตสถานะผลงาน ${workId} เป็น ${status}`);
        loadOverview();
        onDataChanged();
      } else if (res.status === 401) {
        onSetToken(null);
        onErrorToast('เซสชันผู้ดูแลระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่');
      } else {
        onErrorToast(data.error || 'ไม่สามารถอัปเดตสถานะได้');
        if (res.status === 404) {
          loadOverview();
        }
      }
    } catch {
      onErrorToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่ออัปเดตสถานะได้');
    } finally {
      setUpdatingWorkId(null);
    }
  };

  const handleDeleteWork = async (workId: string) => {
    if (!token) return;
    let res = await fetch(`/api/admin/works/${encodeURIComponent(workId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 403 || res.status === 405) {
      res = await fetch(`/api/admin/works/${encodeURIComponent(workId)}/delete`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      onSuccessToast(`ลบผลงาน ${workId} แล้ว`);
      loadOverview();
      onDataChanged();
    } else if (res.status === 401) {
      onSetToken(null);
      onErrorToast('เซสชันผู้ดูแลระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่');
    } else {
      onErrorToast(data.error || 'ไม่สามารถลบผลงานได้');
      if (res.status === 404) {
        loadOverview();
      }
    }
  };

  const handleClearAllWorks = async () => {
    if (!token) return;
    setClearingAllWorks(true);
    try {
      const res = await fetch('/api/admin/works', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setConfirmClearAllWorks(false);
        onSuccessToast(
          `เคลียร์ผลงานทั้งหมด (${data.clearedWorks ?? 0} รายการ) และคะแนนโหวตทั้งหมดเรียบร้อยแล้ว`
        );
        loadOverview();
        onDataChanged();
      } else {
        onErrorToast('ไม่สามารถเคลียร์ผลงานทั้งหมดได้');
      }
    } finally {
      setClearingAllWorks(false);
    }
  };

  const handleSaveEditWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingWork) return;
    let res = await fetch(`/api/admin/works/${encodeURIComponent(editingWork.workId)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(editingWork),
    });
    if (res.status === 403 || res.status === 405) {
      res = await fetch(`/api/admin/works/${encodeURIComponent(editingWork.workId)}/edit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(editingWork),
      });
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      onSuccessToast('บันทึกการแก้ไขผลงานแล้ว');
      setEditingWork(null);
      loadOverview();
      onDataChanged();
    } else if (res.status === 401) {
      onSetToken(null);
      onErrorToast('เซสชันผู้ดูแลระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่');
    } else {
      onErrorToast(data.error || 'บันทึกการแก้ไขไม่สำเร็จ');
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/students', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        studentId: newSid,
        studentName: newSname,
        classLevel: newSclass,
        room: newSroom,
        academicYear: newSyear,
        activeStatus: 'Active',
      }),
    });
    if (res.ok) {
      onSuccessToast('บันทึกรายชื่อนักเรียนแล้ว');
      setNewSid('');
      setNewSname('');
      loadOverview();
    } else {
      const d = await res.json();
      onErrorToast(d.error || 'เกิดข้อผิดพลาด');
    }
  };

  const handleToggleStudent = async (s: StudentRecord) => {
    if (!token) return;
    await fetch('/api/admin/students', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...s,
        activeStatus: s.activeStatus === 'Active' ? 'Inactive' : 'Active',
      }),
    });
    loadOverview();
  };

  const handleDeleteStudent = async (s: StudentRecord) => {
    if (!token) return;
    await fetch(`/api/admin/students/${encodeURIComponent(s.studentId)}/${encodeURIComponent(s.academicYear)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    onSuccessToast('ลบรายชื่อนักเรียนแล้ว');
    loadOverview();
  };

  const handleUpdateVoteStatus = async (voteId: string, voteStatus: 'Valid' | 'Void') => {
    if (!token || updatingVoteId) return;
    setUpdatingVoteId(voteId);
    try {
      const url = `/api/admin/votes/${encodeURIComponent(voteId)}/status`;
      let res = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ voteStatus }),
      });
      if (res.status === 403 || res.status === 405) {
        res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ voteStatus }),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onSuccessToast(
          voteStatus === 'Void'
            ? `ยกเลิกคะแนนโหวต ${voteId} แล้ว`
            : `คืนสิทธิ์คะแนนโหวต ${voteId} แล้ว`
        );
        loadOverview();
        onDataChanged();
      } else if (res.status === 401) {
        onSetToken(null);
        onErrorToast('เซสชันผู้ดูแลระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่');
      } else {
        onErrorToast(data.error || 'ไม่สามารถอัปเดตสถานะโหวตได้');
      }
    } catch {
      onErrorToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่ออัปเดตผลโหวตได้');
    } finally {
      setUpdatingVoteId(null);
    }
  };

  const handleDeleteVote = async (voteId: string) => {
    if (!token || updatingVoteId) return;
    setUpdatingVoteId(voteId);
    try {
      let res = await fetch(`/api/admin/votes/${encodeURIComponent(voteId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 403 || res.status === 405) {
        res = await fetch(`/api/admin/votes/${encodeURIComponent(voteId)}/delete`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setConfirmDeleteVoteId(null);
        onSuccessToast(`ลบรายการโหวต ${voteId} แล้ว`);
        loadOverview();
        onDataChanged();
      } else if (res.status === 401) {
        onSetToken(null);
        onErrorToast('เซสชันผู้ดูแลระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่');
      } else {
        onErrorToast(data.error || 'ไม่สามารถลบรายการโหวตได้');
      }
    } catch {
      onErrorToast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อลบรายการโหวตได้');
    } finally {
      setUpdatingVoteId(null);
    }
  };

  const handleClearAllVotes = async () => {
    if (!token || clearingAllVotes) return;
    setClearingAllVotes(true);
    try {
      let res = await fetch('/api/admin/votes', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 403 || res.status === 405) {
        res = await fetch('/api/admin/votes/clear', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setConfirmClearAllVotes(false);
        onSuccessToast(`ล้างผลโหวตทั้งหมด (${data.clearedVotes ?? 0} รายการ) เรียบร้อยแล้ว`);
        loadOverview();
        onDataChanged();
      } else if (res.status === 401) {
        onSetToken(null);
        onErrorToast('เซสชันผู้ดูแลระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่');
      } else {
        onErrorToast('ไม่สามารถล้างผลโหวตทั้งหมดได้');
      }
    } finally {
      setClearingAllVotes(false);
    }
  };

  const handleCsvImport = async () => {
    if (!token || !csvText.trim()) return;
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const students = lines.map((line) => {
      const [studentId, studentName, classLevel, room, academicYear] = line.split(',').map((c) => c.trim());
      return {
        studentId,
        studentName,
        classLevel: (classLevel || 'ม.3') as ClassLevel,
        room: room || 'M3.1',
        academicYear: academicYear || settingsForm?.currentAcademicYear || '2569',
        activeStatus: 'Active',
      };
    });
    const res = await fetch('/api/admin/students/import', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ students }),
    });
    const d = await res.json();
    if (res.ok) {
      onSuccessToast(`นำเข้าข้อมูลนักเรียนสำเร็จ ${d.importedCount} รายการ`);
      setCsvText('');
      loadOverview();
    } else {
      onErrorToast(d.error || 'นำเข้าข้อมูลไม่สำเร็จ');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !settingsForm) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ...settingsForm, maxFileSizeMB: 500 }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      onSuccessToast('บันทึกการตั้งค่าระบบเรียบร้อยแล้ว');
      loadOverview();
      onDataChanged();
    } else {
      onErrorToast(data.error || 'บันทึกการตั้งค่าไม่สำเร็จ');
    }
  };

  const handleTestGasConnection = async () => {
    if (!token || !settingsForm) return;
    setGasTesting(true);
    setGasTestResult(null);
    try {
      const res = await fetch('/api/admin/gas/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          gasWebAppUrl: settingsForm.gasWebAppUrl,
          spreadsheetId: settingsForm.spreadsheetId,
          driveFolderId: settingsForm.driveFolderId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || 'เชื่อมต่อ Google Sheets & Drive ไม่สำเร็จ';
        setGasTestResult({ ok: false, message: msg });
        onErrorToast(msg);
      } else {
        const msg = `เชื่อมต่อสำเร็จ: ชีต "${data.spreadsheetName || data.spreadsheetId}" และโฟลเดอร์ "${data.rootFolderName || 'Activities'}"`;
        setGasTestResult({
          ok: true,
          message: msg,
          spreadsheetUrl: data.spreadsheetUrl,
        });
        if (data.spreadsheetId) {
          setSettingsForm((prev) => (prev ? { ...prev, spreadsheetId: String(data.spreadsheetId) } : prev));
        }
        onSuccessToast('เชื่อมต่อ Google Sheets และ Google Drive สำเร็จ!');
        loadOverview();
      }
    } finally {
      setGasTesting(false);
    }
  };

  const handleSyncAllToGas = async () => {
    if (!token || !settingsForm) return;
    if (!settingsForm.gasWebAppUrl?.trim()) {
      onErrorToast('กรุณากรอกและบันทึก Google Apps Script Web App URL (/exec) ก่อนซิงค์');
      return;
    }
    setGasSyncing(true);
    try {
      // Save latest settings first so sync-all uses current URL/IDs
      const saveRes = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settingsForm),
      });
      if (!saveRes.ok) {
        const errData = await saveRes.json().catch(() => ({}));
        onErrorToast(errData.error || 'บันทึกการตั้งค่าไม่สำเร็จ');
        return;
      }

      const res = await fetch('/api/admin/gas/sync-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onErrorToast(data.error || 'ซิงค์ข้อมูลไม่สำเร็จ');
      } else if (data.errors && data.errors.length > 0) {
        setGasTestResult({
          ok: false,
          message: `ซิงค์ได้ ${data.syncedWorks} ผลงาน / ${data.syncedVotes} โหวต แต่พบข้อผิดพลาด: ${data.errors[0]}`,
        });
        onErrorToast(`ซิงค์บางรายการไม่สำเร็จ (${data.errors.length} รายการ)`);
      } else {
        setGasTestResult({
          ok: true,
          message: `ซิงค์สำเร็จทั้งหมด ${data.syncedWorks} ผลงาน และ ${data.syncedVotes} คะแนนโหวต เข้า Google Sheets & Google Drive แล้ว`,
        });
        onSuccessToast(`ซิงค์ ${data.syncedWorks} ผลงานเข้า Sheet & Drive สำเร็จ!`);
      }
      loadOverview();
    } finally {
      setGasSyncing(false);
    }
  };

  if (!token) {
    const isFirstRun = authStatus && !authStatus.configuredByEnv && !authStatus.hasClaimedPassword;
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/15 rounded-2xl p-7 space-y-6 shadow-sm dark:shadow-none">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-600/15 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {isFirstRun ? 'ตั้งรหัสผ่านผู้ดูแลระบบครั้งแรก' : 'เข้าสู่ระบบผู้ดูแลระบบ'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isFirstRun
                ? 'กำหนดรหัสผ่านสำหรับครูผู้ดูแลกิจกรรม (อย่างน้อย 6 ตัวอักษร) เพื่อจัดการผลงานและตั้งค่า Google Apps Script'
                : 'สำหรับครูและผู้ดูแลระบบ เพื่ออนุมัติผลงาน จัดการรายชื่อนักเรียน และตรวจสอบผลโหวต'}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-pass-input" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                รหัสผ่านผู้ดูแลระบบ
              </label>
              <input
                id="admin-pass-input"
                type="password"
                required
                minLength={isFirstRun ? 6 : 1}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="กรอกรหัสผ่าน..."
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-60"
            >
              {authLoading
                ? 'กำลังตรวจสอบ...'
                : isFirstRun
                ? 'ตั้งรหัสผ่านและเข้าสู่ระบบ'
                : 'เข้าสู่ระบบ'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredWorks = (overview?.works || []).filter((w) =>
    statusFilter === 'ALL' ? true : w.status === statusFilter
  );
  const currentGasContent = gasFiles.find((f) => f.filename === selectedGasFile)?.content || '';

  // Available academic years across settings, works, students, votes
  const overviewYears = overview
    ? Array.from(
        new Set<string>([
          ...(overview.settings.availableYears || []),
          overview.settings.currentAcademicYear,
          ...overview.works.map((w) => w.academicYear),
          ...overview.students.map((s) => s.academicYear),
          ...overview.votes.map((v) => v.academicYear),
        ].filter(Boolean))
      ).sort((a, b) => b.localeCompare(a))
    : [];

  // Year-scoped datasets for System Overview
  const scopedWorks = overview
    ? overviewYear === 'ALL'
      ? overview.works
      : overview.works.filter((w) => w.academicYear === overviewYear)
    : [];
  const scopedStudents = overview
    ? overviewYear === 'ALL'
      ? overview.students
      : overview.students.filter((s) => s.academicYear === overviewYear)
    : [];
  const scopedVotes = overview
    ? overviewYear === 'ALL'
      ? overview.votes
      : overview.votes.filter((v) => v.academicYear === overviewYear)
    : [];

  const scopedApprovedWorks = scopedWorks.filter((w) => w.status === 'Approved');
  const scopedPendingWorks = scopedWorks.filter((w) => w.status === 'Pending');
  const scopedRejectedWorks = scopedWorks.filter((w) => w.status === 'Rejected');
  const scopedValidVotes = scopedVotes.filter((v) => v.voteStatus === 'Valid');
  const scopedVoidVotes = scopedVotes.filter((v) => v.voteStatus !== 'Valid');

  const scopedApprovalRate =
    scopedWorks.length > 0 ? (scopedApprovedWorks.length / scopedWorks.length) * 100 : 0;
  const scopedTotalBytes = scopedWorks.reduce((sum, w) => sum + (w.fileSizeBytes || 0), 0);
  const scopedTotalMB = scopedTotalBytes / (1024 * 1024);

  const scopedUniqueCreators = new Set(scopedWorks.map((w) => w.studentId)).size;
  const scopedUniqueRooms = new Set(scopedWorks.map((w) => `${w.classLevel}/${w.room}`)).size;
  const scopedActiveStudents = scopedStudents.filter((s) => s.activeStatus === 'Active').length;
  const scopedInactiveStudents = scopedStudents.length - scopedActiveStudents;

  const scopedUniqueVoters = new Set(scopedValidVotes.map((v) => v.studentId)).size;
  const scopedAvgVotesPerApproved =
    scopedApprovedWorks.length > 0 ? scopedValidVotes.length / scopedApprovedWorks.length : 0;

  // Map valid vote count per work in current scope
  const scopedVoteMap = new Map<string, number>();
  for (const v of scopedValidVotes) {
    scopedVoteMap.set(v.workId, (scopedVoteMap.get(v.workId) || 0) + 1);
  }
  const getScopedWorkVotes = (w: AdminWork) =>
    scopedVoteMap.get(w.workId) ?? w.voteCount ?? 0;

  const gradeLevels: ClassLevel[] = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
  const gradeBreakdown = gradeLevels.map((level) => {
    const worksInGrade = scopedWorks.filter((w) => w.classLevel === level);
    const approved = worksInGrade.filter((w) => w.status === 'Approved').length;
    const pending = worksInGrade.filter((w) => w.status === 'Pending').length;
    const rejected = worksInGrade.filter((w) => w.status === 'Rejected').length;
    const creators = new Set(worksInGrade.map((w) => w.studentId)).size;
    const votes = worksInGrade.reduce((sum, w) => sum + getScopedWorkVotes(w), 0);
    const voteSharePct = scopedValidVotes.length > 0 ? (votes / scopedValidVotes.length) * 100 : 0;
    return {
      level,
      total: worksInGrade.length,
      approved,
      pending,
      rejected,
      creators,
      votes,
      voteSharePct,
    };
  });

  const roomMap = new Map<
    string,
    { key: string; classLevel: ClassLevel; room: string; total: number; approved: number; creators: Set<string>; votes: number }
  >();
  for (const w of scopedWorks) {
    const key = `${w.classLevel} / ${w.room}`;
    if (!roomMap.has(key)) {
      roomMap.set(key, {
        key,
        classLevel: w.classLevel,
        room: w.room,
        total: 0,
        approved: 0,
        creators: new Set<string>(),
        votes: 0,
      });
    }
    const entry = roomMap.get(key)!;
    entry.total += 1;
    if (w.status === 'Approved') entry.approved += 1;
    entry.creators.add(w.studentId);
    entry.votes += getScopedWorkVotes(w);
  }
  const roomBreakdown = Array.from(roomMap.values())
    .map((r) => ({ ...r, creatorCount: r.creators.size }))
    .sort((a, b) => b.votes - a.votes || b.total - a.total || a.key.localeCompare(b.key));

  const yearlyComparison = overview
    ? overviewYears.map((yr) => {
        const yWorks = overview.works.filter((w) => w.academicYear === yr);
        const yVotes = overview.votes.filter((v) => v.academicYear === yr && v.voteStatus === 'Valid');
        const yStudents = overview.students.filter((s) => s.academicYear === yr);
        return {
          year: yr,
          totalWorks: yWorks.length,
          approvedWorks: yWorks.filter((w) => w.status === 'Approved').length,
          pendingWorks: yWorks.filter((w) => w.status === 'Pending').length,
          creators: new Set(yWorks.map((w) => w.studentId)).size,
          rosterCount: yStudents.length,
          validVotes: yVotes.length,
        };
      })
    : [];

  const topScopedWorks = [...scopedWorks]
    .sort((a, b) => getScopedWorkVotes(b) - getScopedWorkVotes(a) || b.submitDate.localeCompare(a.submitDate))
    .slice(0, 5);

  const pendingTotalGlobal = overview?.stats.pendingWorks ?? 0;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">ระบบผู้ดูแล (Admin Panel)</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            ภาพรวมสถิติ อนุมัติผลงาน ตรวจสอบการโหวต จัดการรายชื่อนักเรียน และส่งออกโค้ด Google Apps Script
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loadingOverview}
            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1.5 shadow-sm dark:shadow-none"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
            <span>รีเฟรช</span>
          </button>
          <button
            type="button"
            onClick={() => onSetToken(null)}
            className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2 shadow-sm dark:shadow-none"
          >
            <LogOut className="w-4 h-4" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-xl w-fit shadow-sm dark:shadow-none">
        {[
          { key: 'overview' as AdminTab, label: 'ภาพรวมระบบ' },
          {
            key: 'works' as AdminTab,
            label: pendingTotalGlobal > 0 ? `จัดการผลงาน (รออนุมัติ ${pendingTotalGlobal})` : 'จัดการผลงาน',
          },
          { key: 'students' as AdminTab, label: 'รายชื่อนักเรียน' },
          { key: 'votes' as AdminTab, label: 'ประวัติการโหวต' },
          { key: 'settings' as AdminTab, label: 'ตั้งค่าระบบ' },
          { key: 'gas' as AdminTab, label: 'Google Apps Script (9 ไฟล์)' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === item.key
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loadingOverview && !overview ? (
        <div className="h-64 bg-slate-200 dark:bg-[#0D1426] rounded-2xl animate-pulse" />
      ) : (
        <>
          {/* Tab 0: Detailed System Overview (ภาพรวมระบบ) */}
          {tab === 'overview' && overview && (
            <div className="space-y-8">
              {/* Year Filter Header Bar */}
              <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm dark:shadow-none">
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    ภาพรวมระบบ{overviewYear === 'ALL' ? ' (ทุกปีการศึกษา)' : ` · ปีการศึกษา ${overviewYear}`}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    สรุปข้อมูลผลงาน นักเรียน ผู้เข้าชม และคะแนนโหวตแยกตามปีการศึกษา ระดับชั้น และห้องเรียน
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOverviewYear('ALL')}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        overviewYear === 'ALL'
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-500'
                          : 'bg-slate-50 dark:bg-[#070B16] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      ทุกปีการศึกษา
                    </button>
                    {overviewYears.map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setOverviewYear(yr)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border tabular-nums transition-colors whitespace-nowrap ${
                          overviewYear === yr
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-500'
                            : 'bg-slate-50 dark:bg-[#070B16] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        ปี {yr}
                      </button>
                    ))}
                  </div>

                  <label htmlFor="admin-overview-year-select" className="sr-only">
                    เลือกปีการศึกษา
                  </label>
                  <select
                    id="admin-overview-year-select"
                    value={overviewYear}
                    onChange={(e) => setOverviewYear(e.target.value)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-white/15 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500"
                  >
                    <option value="ALL">แสดงทุกปีการศึกษา</option>
                    {overviewYears.map((yr) => (
                      <option key={yr} value={yr}>
                        ปีการศึกษา {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 4 Detailed KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm dark:shadow-none flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">จำนวนผลงาน</p>
                      <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        อนุมัติ {scopedApprovalRate.toFixed(0)}%
                      </span>
                    </div>
                    <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1.5">
                      {scopedWorks.length.toLocaleString()}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    <div className="flex justify-between">
                      <span>อนุมัติแล้ว</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {scopedApprovedWorks.length.toLocaleString()} รายการ
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>รออนุมัติ / ปฏิเสธ</span>
                      <span>
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          {scopedPendingWorks.length.toLocaleString()}
                        </span>{' '}
                        /{' '}
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          {scopedRejectedWorks.length.toLocaleString()}
                        </span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>ขนาดไฟล์วิดีโอรวม</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {scopedTotalMB >= 1024
                          ? `${(scopedTotalMB / 1024).toFixed(2)} GB`
                          : `${scopedTotalMB.toFixed(1)} MB`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm dark:shadow-none flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">นักเรียนและผู้สร้างสรรค์</p>
                      <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                        {scopedUniqueRooms.toLocaleString()} ห้องเรียน
                      </span>
                    </div>
                    <p className="text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
                      {scopedUniqueCreators.toLocaleString()}
                      <span className="text-sm font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                        ผู้ส่งผลงาน
                      </span>
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    <div className="flex justify-between">
                      <span>รายชื่อในทะเบียน STUDENTS</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {scopedStudents.length.toLocaleString()} คน
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>ใช้งานได้ / ระงับสิทธิ์</span>
                      <span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {scopedActiveStudents.toLocaleString()}
                        </span>{' '}
                        / {scopedInactiveStudents.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>สิทธิ์รหัสอัตโนมัติ</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">10000–50000</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm dark:shadow-none flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">คะแนนโหวต</p>
                      <span className="text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                        เฉลี่ย {scopedAvgVotesPerApproved.toFixed(1)} / ผลงาน
                      </span>
                    </div>
                    <p className="text-3xl font-bold tabular-nums text-blue-600 dark:text-blue-400 mt-1.5">
                      {scopedValidVotes.length.toLocaleString()}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    <div className="flex justify-between">
                      <span>นักเรียนที่ร่วมโหวต (ไม่ซ้ำรหัส)</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {scopedUniqueVoters.toLocaleString()} คน
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>คะแนนโหวตที่ไม่นับผล (Void)</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {scopedVoidVotes.length.toLocaleString()} รายการ
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>สถานะระบบโหวต</span>
                      <span
                        className={`font-semibold ${
                          overview.settings.voteOpen
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {overview.settings.voteOpen ? 'เปิดรับโหวต' : 'ปิดโหวตชั่วคราว'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm dark:shadow-none flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">ผู้เข้าชมและระบบ</p>
                      <span className="text-xs font-medium text-violet-600 dark:text-violet-400 tabular-nums">
                        ปีระบบ {overview.settings.currentAcademicYear}
                      </span>
                    </div>
                    <p className="text-3xl font-bold tabular-nums text-violet-600 dark:text-violet-400 mt-1.5">
                      {(overview.stats.totalViews ?? 0).toLocaleString()}
                      <span className="text-sm font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                        ครั้ง
                      </span>
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <div className="flex justify-between">
                      <span>การส่งผลงาน</span>
                      <span
                        className={`font-semibold ${
                          overview.settings.submitOpen
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {overview.settings.submitOpen ? 'เปิดรับผลงาน' : 'ปิดรับผลงาน'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Google Apps Script</span>
                      <span
                        className={`font-semibold ${
                          overview.settings.gasWebAppUrl
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {overview.settings.gasWebAppUrl ? 'เชื่อมต่อแล้ว' : 'ยังไม่ตั้งค่า'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="shrink-0">ซิงค์ล่าสุด</span>
                      <span className="truncate tabular-nums text-slate-800 dark:text-slate-200">
                        {overview.settings.gasLastSyncAt
                          ? new Date(overview.settings.gasLastSyncAt).toLocaleString('th-TH')
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pending Approval Alert Strip if any pending in scope */}
              {scopedPendingWorks.length > 0 && (
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                        มีผลงานรออนุมัติใน{overviewYear === 'ALL' ? 'ระบบ' : `ปีการศึกษา ${overviewYear}`}{' '}
                        จำนวน {scopedPendingWorks.length.toLocaleString()} รายการ
                      </h3>
                      <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                        สามารถกดอนุมัติหรือปฏิเสธได้ทันทีด้านล่าง หรือไปที่แท็บจัดการผลงาน
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('Pending');
                        setTab('works');
                      }}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 whitespace-nowrap self-start sm:self-auto"
                    >
                      ดูทั้งหมดในจัดการผลงาน
                    </button>
                  </div>

                  <div className="divide-y divide-amber-200/70 dark:divide-amber-500/20 bg-white/80 dark:bg-[#0D1426]/80 rounded-xl border border-amber-200/80 dark:border-amber-500/20">
                    {scopedPendingWorks.slice(0, 5).map((w) => (
                      <div
                        key={`pending-${w.workId}`}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {w.workTitle}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                            {w.workId} · {w.studentName} ({w.studentId}) · {w.classLevel} / {w.room} · ปี {w.academicYear}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={updatingWorkId === w.workId}
                            onClick={() => handleUpdateStatus(w.workId, 'Approved')}
                            className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>อนุมัติ</span>
                          </button>
                          <button
                            type="button"
                            disabled={updatingWorkId === w.workId}
                            onClick={() => handleUpdateStatus(w.workId, 'Rejected')}
                            className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50 flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>ปฏิเสธ</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Grade Level Breakdown Table (ม.1 - ม.6) */}
              <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm dark:shadow-none">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      รายละเอียดแยกตามระดับชั้น (ม.1 – ม.6)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      แสดงจำนวนผลงาน สถานะการอนุมัติ ผู้ร่วมส่ง และสัดส่วนคะแนนโหวตของแต่ละระดับชั้น
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B16] text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <tr>
                        <th className="py-3 px-5">ระดับชั้น</th>
                        <th className="py-3 px-4 text-right">ผลงานทั้งหมด</th>
                        <th className="py-3 px-4 text-right">อนุมัติแล้ว</th>
                        <th className="py-3 px-4 text-right">รออนุมัติ</th>
                        <th className="py-3 px-4 text-right">ปฏิเสธ</th>
                        <th className="py-3 px-4 text-right">ผู้ส่ง (คน)</th>
                        <th className="py-3 px-5 text-right">คะแนนโหวต (สัดส่วน)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/10 tabular-nums">
                      {gradeBreakdown.map((row) => (
                        <tr key={row.level} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                          <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">
                            {row.level}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white">
                            {row.total.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right text-emerald-600 dark:text-emerald-400 font-medium">
                            {row.approved.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right text-amber-600 dark:text-amber-400">
                            {row.pending.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right text-rose-600 dark:text-rose-400">
                            {row.rejected.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300">
                            {row.creators.toLocaleString()}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <div className="flex items-center justify-end gap-3">
                              <span className="font-semibold text-blue-600 dark:text-blue-400">
                                {row.votes.toLocaleString()}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 w-12 text-right">
                                {row.voteSharePct.toFixed(1)}%
                              </span>
                              <div className="w-20 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden hidden sm:block">
                                <div
                                  className="h-full rounded-full bg-blue-600 dark:bg-blue-400"
                                  style={{ width: `${Math.min(100, row.voteSharePct)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 2-Column Deep Analytics: Yearly Comparison + Rooms | Top Works in Scope */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Column: Yearly Summary + Classroom Breakdown */}
                <div className="lg:col-span-6 space-y-6">
                  {/* Yearly Comparison */}
                  <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm dark:shadow-none">
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        สรุปแยกตามปีการศึกษา
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        กดที่ปีการศึกษาเพื่อสลับดูภาพรวมเฉพาะปีนั้น
                      </p>
                    </div>
                    <div className="divide-y divide-slate-200 dark:divide-white/10 tabular-nums">
                      {yearlyComparison.map((y) => {
                        const isSelected = overviewYear === y.year;
                        return (
                          <button
                            key={y.year}
                            type="button"
                            onClick={() => setOverviewYear(isSelected ? 'ALL' : y.year)}
                            className={`w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 transition-colors ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-blue-600/15'
                                : 'hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                            }`}
                          >
                            <div>
                              <div className="text-sm font-bold text-slate-900 dark:text-white">
                                ปีการศึกษา {y.year}
                                {y.year === overview.settings.currentAcademicYear ? ' (ปีปัจจุบัน)' : ''}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                อนุมัติแล้ว {y.approvedWorks} · รออนุมัติ {y.pendingWorks} · นักเรียนในทะเบียน {y.rosterCount} คน
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-white">
                                {y.totalWorks.toLocaleString()} ผลงาน
                              </div>
                              <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                                {y.validVotes.toLocaleString()} โหวต
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Classroom Breakdown */}
                  <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm dark:shadow-none">
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        สรุปแยกตามห้องเรียน ({roomBreakdown.length} ห้อง)
                      </h3>
                    </div>
                    {roomBreakdown.length === 0 ? (
                      <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                        ยังไม่มีผลงานในปีการศึกษาที่เลือก
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-white/10 tabular-nums max-h-72 overflow-y-auto">
                        {roomBreakdown.map((r) => (
                          <div
                            key={r.key}
                            className="px-5 py-3 flex items-center justify-between gap-4 text-sm"
                          >
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-white">{r.key}</span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">
                                ผู้ส่ง {r.creatorCount} คน
                              </span>
                            </div>
                            <div className="text-right text-xs">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {r.total} ผลงาน (อนุมัติ {r.approved})
                              </span>
                              <span className="text-blue-600 dark:text-blue-400 font-semibold ml-3">
                                {r.votes.toLocaleString()} โหวต
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Top 5 Works in Selected Year */}
                <div className="lg:col-span-6 bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm dark:shadow-none flex flex-col">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        5 อันดับผลงานคะแนนสูงสุด
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {overviewYear === 'ALL' ? 'รวมทุกปีการศึกษา' : `เฉพาะปีการศึกษา ${overviewYear}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('ALL');
                        setTab('works');
                      }}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      จัดการผลงานทั้งหมด
                    </button>
                  </div>

                  {topScopedWorks.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400 flex-1 flex items-center justify-center">
                      ยังไม่มีผลงานในปีการศึกษาที่เลือก
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-white/10">
                      {topScopedWorks.map((w, idx) => {
                        const votes = getScopedWorkVotes(w);
                        const share = scopedValidVotes.length > 0 ? (votes / scopedValidVotes.length) * 100 : 0;
                        return (
                          <div
                            key={`top-${w.workId}`}
                            className="p-4 px-5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/[0.02]"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <span
                                className={`tabular-nums text-base font-bold w-7 shrink-0 ${
                                  idx === 0
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : idx === 1
                                    ? 'text-slate-500 dark:text-slate-300'
                                    : idx === 2
                                    ? 'text-orange-600 dark:text-orange-400'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {w.workTitle}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {w.studentName} · {w.classLevel} / {w.room} · ปี {w.academicYear} ·{' '}
                                  <span
                                    className={
                                      w.status === 'Approved'
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : w.status === 'Pending'
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                    }
                                  >
                                    {w.status}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0 tabular-nums">
                              <div className="text-sm font-bold text-blue-600 dark:text-blue-400">
                                {votes.toLocaleString()} โหวต
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {share.toFixed(1)}%
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab 1: Works Management */}
          {tab === 'works' && (
            <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 md:p-6 space-y-5 shadow-sm dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">รายการผลงานทั้งหมด</h2>
                <div className="flex flex-wrap items-center gap-2">
                  {(overview?.works.length || 0) > 0 && (
                    <div className="flex items-center gap-1.5 mr-2">
                      {!confirmClearAllWorks ? (
                        <button
                          type="button"
                          onClick={() => setConfirmClearAllWorks(true)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/25 flex items-center gap-1.5 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ล้างผลงานทั้งหมด</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={clearingAllWorks}
                            onClick={handleClearAllWorks}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-60 transition-colors"
                          >
                            {clearingAllWorks ? 'กำลังล้าง...' : 'ยืนยันลบผลงานทั้งหมด'}
                          </button>
                          <button
                            type="button"
                            disabled={clearingAllWorks}
                            onClick={() => setConfirmClearAllWorks(false)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
                          >
                            ยกเลิก
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {(['ALL', 'Pending', 'Approved', 'Rejected'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                          statusFilter === st
                            ? 'bg-slate-900 text-white dark:bg-white/15 dark:text-white'
                            : 'bg-slate-100 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {st === 'ALL' ? 'ทั้งหมด' : st === 'Pending' ? 'รออนุมัติ' : st === 'Approved' ? 'อนุมัติแล้ว' : 'ปฏิเสธ'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-white/10 rounded-xl">
                {filteredWorks.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">ไม่มีรายการผลงานในหมวดนี้</p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B16] text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <tr>
                        <th className="py-3 px-4">รหัสผลงาน</th>
                        <th className="py-3 px-4">ชื่อผลงาน</th>
                        <th className="py-3 px-4">ผู้ส่ง (รหัส)</th>
                        <th className="py-3 px-4">ชั้น / ห้อง</th>
                        <th className="py-3 px-4">ปี</th>
                        <th className="py-3 px-4 text-right">โหวต</th>
                        <th className="py-3 px-4">สถานะ</th>
                        <th className="py-3 px-4 text-right">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                      {filteredWorks.map((w) => (
                        <tr key={w.workId} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                          <td className="py-3 px-4 font-mono-tabular text-xs text-blue-600 dark:text-blue-400 whitespace-nowrap">
                            {w.workId}
                          </td>
                          <td className="py-3 px-4 text-slate-900 dark:text-white font-medium max-w-[240px]">
                            <div className="truncate" title={w.workTitle}>{w.workTitle}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-500 truncate flex items-center gap-1 mt-0.5">
                              <FolderOpen className="w-3 h-3 shrink-0" />
                              <span className="truncate">{w.driveFolderPath}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {w.studentName}{' '}
                            <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-500">({w.studentId})</span>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {w.classLevel} / {w.room}
                          </td>
                          <td className="py-3 px-4 tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {w.academicYear}
                          </td>
                          <td className="py-3 px-4 tabular-nums text-right font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            {w.voteCount}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`text-xs font-medium ${
                                w.status === 'Approved'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : w.status === 'Pending'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {w.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={updatingWorkId === w.workId}
                                onClick={() => handleUpdateStatus(w.workId, 'Approved')}
                                title="อนุมัติ"
                                className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 disabled:opacity-50 flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{updatingWorkId === w.workId ? 'กำลังบันทึก...' : 'อนุมัติ'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={updatingWorkId === w.workId}
                                onClick={() => handleUpdateStatus(w.workId, 'Rejected')}
                                title="ปฏิเสธ"
                                className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50 dark:bg-amber-600/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-600/25 disabled:opacity-50 flex items-center gap-1"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>ปฏิเสธ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingWork({ ...w })}
                                title="แก้ไข"
                                className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWork(w.workId)}
                                title="ลบ"
                                className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-50 dark:bg-rose-600/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-600/25 flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Student Roster */}
          {tab === 'students' && overview && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-500/30 text-sm text-blue-900 dark:text-blue-100">
                ระบบเปิดสิทธิ์ให้รหัสนักเรียน 5 หลัก ตั้งแต่ <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">10000</span> ถึง{' '}
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">50000</span> สามารถกรอกส่งผลงานและโหวตได้ทั้งหมดโดยอัตโนมัติ (สามารถเพิ่มรายชื่อพิเศษหรือระงับสิทธิ์เฉพาะรหัสได้ด้านล่าง)
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form
                  onSubmit={handleAddStudent}
                  className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-6 space-y-4 shadow-sm dark:shadow-none"
                >
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">เพิ่ม/อัปเดตรายชื่อนักเรียน</h2>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={newSid}
                      onChange={(e) => setNewSid(e.target.value)}
                      placeholder="รหัสนักเรียน (เช่น 69011)"
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={newSname}
                      onChange={(e) => setNewSname(e.target.value)}
                      placeholder="ชื่อ-นามสกุล"
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                    />
                    <select
                      value={newSclass}
                      onChange={(e) => setNewSclass(e.target.value as ClassLevel)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm"
                    >
                      {['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={newSroom}
                      onChange={(e) => setNewSroom(e.target.value)}
                      placeholder="ห้อง (เช่น M3.1)"
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={newSyear}
                      onChange={(e) => setNewSyear(e.target.value)}
                      placeholder="ปีการศึกษา"
                      className="col-span-2 min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>บันทึกรายชื่อ</span>
                  </button>
                </form>

                <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-6 space-y-4 shadow-sm dark:shadow-none">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">นำเข้าข้อมูลแบบกลุ่ม (CSV)</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    รูปแบบ: รหัสนักเรียน,ชื่อ-นามสกุล,ระดับชั้น,ห้องเรียน,ปีการศึกษา (1 บรรทัดต่อ 1 คน)
                  </p>
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="69012,สมชาย ใจดี,ม.4,M4.1,2569"
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={handleCsvImport}
                    className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-white bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-200 dark:border-transparent flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    <span>นำเข้ารายชื่อ</span>
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl overflow-x-auto shadow-sm dark:shadow-none">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-transparent text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3.5 px-5">รหัสนักเรียน</th>
                      <th className="py-3.5 px-5">ชื่อ-นามสกุล</th>
                      <th className="py-3.5 px-5">ชั้น/ห้อง</th>
                      <th className="py-3.5 px-5">ปีการศึกษา</th>
                      <th className="py-3.5 px-5">สถานะ</th>
                      <th className="py-3.5 px-5 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                    {overview.students.map((s) => (
                      <tr key={`${s.studentId}-${s.academicYear}`} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="py-3 px-5 font-mono-tabular text-blue-600 dark:text-blue-400">{s.studentId}</td>
                        <td className="py-3 px-5 text-slate-900 dark:text-white">{s.studentName}</td>
                        <td className="py-3 px-5 text-slate-700 dark:text-slate-300">
                          {s.classLevel} / {s.room}
                        </td>
                        <td className="py-3 px-5 tabular-nums text-slate-700 dark:text-slate-300">{s.academicYear}</td>
                        <td className="py-3 px-5">
                          <button
                            type="button"
                            onClick={() => handleToggleStudent(s)}
                            className={`text-xs font-medium ${
                              s.activeStatus === 'Active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {s.activeStatus}
                          </button>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteStudent(s)}
                            className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-500 dark:hover:text-rose-300"
                          >
                            ลบ
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Vote Audit Logs */}
          {tab === 'votes' && overview && (() => {
            const workTitleMap = new Map(overview.works.map((w) => [w.workId, w.workTitle]));
            const validCount = overview.votes.filter((v) => v.voteStatus === 'Valid').length;
            const voidCount = overview.votes.length - validCount;
            const q = voteSearch.trim().toLowerCase();
            const filteredVotes = overview.votes.filter((v) => {
              if (voteFilter !== 'ALL' && v.voteStatus !== voteFilter) return false;
              if (!q) return true;
              const title = (workTitleMap.get(v.workId) || '').toLowerCase();
              return (
                v.voteId.toLowerCase().includes(q) ||
                v.studentId.toLowerCase().includes(q) ||
                v.workId.toLowerCase().includes(q) ||
                title.includes(q)
              );
            });

            return (
              <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-5 md:p-6 space-y-5 shadow-sm dark:shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">ประวัติการโหวตทั้งหมด</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      ทั้งหมด {overview.votes.length.toLocaleString()} รายการ · นับคะแนน (Valid){' '}
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{validCount.toLocaleString()}</span> · ยกเลิกแล้ว (Void){' '}
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">{voidCount.toLocaleString()}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {overview.votes.length > 0 && (
                      <div className="flex items-center gap-1.5 mr-1">
                        {!confirmClearAllVotes ? (
                          <button
                            type="button"
                            onClick={() => setConfirmClearAllVotes(true)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/25 flex items-center gap-1.5 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ล้างผลโหวตทั้งหมด</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={clearingAllVotes}
                              onClick={handleClearAllVotes}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-60 transition-colors"
                            >
                              {clearingAllVotes ? 'กำลังล้าง...' : 'ยืนยันล้างผลโหวตทั้งหมด'}
                            </button>
                            <button
                              type="button"
                              disabled={clearingAllVotes}
                              onClick={() => setConfirmClearAllVotes(false)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
                            >
                              ยกเลิก
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {(['ALL', 'Valid', 'Void'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setVoteFilter(st)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            voteFilter === st
                              ? 'bg-slate-900 text-white dark:bg-white/15 dark:text-white'
                              : 'bg-slate-100 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {st === 'ALL' ? 'ทั้งหมด' : st === 'Valid' ? 'นับคะแนน (Valid)' : 'ยกเลิก (Void)'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="relative max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={voteSearch}
                    onChange={(e) => setVoteSearch(e.target.value)}
                    placeholder="ค้นหา Vote ID, รหัสนักเรียน, รหัสผลงาน หรือชื่อผลงาน..."
                    className="w-full min-h-[40px] pl-9 pr-4 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="overflow-x-auto border border-slate-200 dark:border-white/10 rounded-xl">
                  {filteredVotes.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      ไม่พบรายการโหวตในหมวดนี้
                    </p>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070B16] text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        <tr>
                          <th className="py-3 px-4">Vote ID</th>
                          <th className="py-3 px-4">รหัสนักเรียนผู้โหวต</th>
                          <th className="py-3 px-4">ผลงาน (WorkID)</th>
                          <th className="py-3 px-4">ปีการศึกษา</th>
                          <th className="py-3 px-4">วันที่โหวต</th>
                          <th className="py-3 px-4">สถานะ</th>
                          <th className="py-3 px-4 text-right">จัดการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                        {filteredVotes.map((v) => {
                          const workTitle = workTitleMap.get(v.workId);
                          const isBusy = updatingVoteId === v.voteId;
                          const isConfirmDelete = confirmDeleteVoteId === v.voteId;
                          return (
                            <tr key={v.voteId} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                              <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {v.voteId}
                              </td>
                              <td className="py-3 px-4 font-mono-tabular text-blue-600 dark:text-blue-400 whitespace-nowrap">
                                {v.studentId}
                              </td>
                              <td className="py-3 px-4 max-w-[240px]">
                                <div className="font-mono-tabular text-xs text-slate-900 dark:text-white">
                                  {v.workId}
                                </div>
                                {workTitle && (
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={workTitle}>
                                    {workTitle}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {v.academicYear}
                              </td>
                              <td className="py-3 px-4 tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {new Date(v.voteDate).toLocaleString('th-TH')}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium ${
                                    v.voteStatus === 'Valid'
                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                      : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
                                  }`}
                                >
                                  {v.voteStatus === 'Valid' ? 'Valid (นับคะแนน)' : 'Void (ยกเลิก)'}
                                </span>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  {v.voteStatus === 'Valid' ? (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleUpdateVoteStatus(v.voteId, 'Void')}
                                      className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50 dark:bg-amber-600/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-600/25 disabled:opacity-50 flex items-center gap-1"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                      <span>ยกเลิกคะแนน</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleUpdateVoteStatus(v.voteId, 'Valid')}
                                      className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 disabled:opacity-50 flex items-center gap-1"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                      <span>คืนสิทธิ์คะแนน</span>
                                    </button>
                                  )}

                                  {!isConfirmDelete ? (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => setConfirmDeleteVoteId(v.voteId)}
                                      aria-label={`ลบผลโหวต ${v.voteId}`}
                                      className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-50 dark:bg-rose-600/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-600/25 disabled:opacity-50 flex items-center gap-1"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>ลบ</span>
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDeleteVote(v.voteId)}
                                        className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-50"
                                      >
                                        {isBusy ? 'กำลังลบ...' : 'ยืนยันลบ'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => setConfirmDeleteVoteId(null)}
                                        className="min-h-[34px] px-2 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10"
                                      >
                                        ยกเลิก
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Tab 4: Settings */}
          {tab === 'settings' && settingsForm && (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-6 md:p-8 space-y-6 shadow-sm dark:shadow-none"
            >
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">ตั้งค่าระบบ (SETTINGS Sheet)</h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">ชื่อเว็บไซต์</label>
                  <input
                    type="text"
                    value={settingsForm.siteName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, siteName: e.target.value })}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">ปีการศึกษาปัจจุบัน</label>
                  <input
                    type="text"
                    value={settingsForm.currentAcademicYear}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, currentAcademicYear: e.target.value })
                    }
                    className="w-full min-h-[44px] px-4 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                    Google Drive Root Folder ID (Activities)
                  </label>
                  <input
                    type="text"
                    name="showcase_drive_folder_id"
                    autoComplete="off"
                    data-lpignore="true"
                    value={settingsForm.driveFolderId}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, driveFolderId: e.target.value })
                    }
                    className="w-full min-h-[44px] px-4 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                    Google Spreadsheet ID (จาก URL ของไฟล์ Sheet หรือเว้นว่างเพื่อสร้างใหม่อัตโนมัติ)
                  </label>
                  <input
                    type="text"
                    name="showcase_spreadsheet_id"
                    autoComplete="off"
                    data-lpignore="true"
                    placeholder="เว้นว่างได้ หรือใส่ ID จาก docs.google.com/spreadsheets/d/..."
                    value={settingsForm.spreadsheetId}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, spreadsheetId: e.target.value })
                    }
                    className="w-full min-h-[44px] px-4 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-mono-tabular"
                  />
                  {settingsForm.spreadsheetId.trim() !== '' &&
                    settingsForm.spreadsheetId.trim() === settingsForm.driveFolderId.trim() && (
                      <div className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
                        <span>
                          ช่องนี้กำลังใส่ ID เดียวกับโฟลเดอร์ Drive อยู่ (ระบบจะค้นหา/สร้างไฟล์ Sheet ใหม่อัตโนมัติในโฟลเดอร์ Activities แทน)
                        </span>
                        <button
                          type="button"
                          onClick={() => setSettingsForm({ ...settingsForm, spreadsheetId: '' })}
                          className="shrink-0 underline text-amber-800 dark:text-amber-200 hover:text-slate-900 dark:hover:text-white"
                        >
                          ล้างช่องนี้
                        </button>
                      </div>
                    )}
                </div>
                <div className="md:col-span-2 bg-slate-50 dark:bg-[#070B16] border border-blue-200 dark:border-blue-500/25 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>เชื่อมต่อ Google Sheets &amp; Google Drive อัตโนมัติ (Apps Script Web App URL)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        เมื่อวางลิงก์ <code className="text-blue-600 dark:text-blue-300">.../exec</code> จาก Google Apps Script ของคุณ ระบบจะส่งวิดีโอ ภาพปก ผลงาน และคะแนนโหวตขึ้น Sheet &amp; Drive ให้อัตโนมัติทุกครั้งที่มีการส่งจากหน้าเว็บนี้
                      </p>
                    </div>
                  </div>

                  <input
                    type="url"
                    name="showcase_gas_webapp_url"
                    autoComplete="off"
                    data-lpignore="true"
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    value={settingsForm.gasWebAppUrl || ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, gasWebAppUrl: e.target.value })
                    }
                    className="w-full min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#0D1426] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-mono-tabular"
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={gasTesting || gasSyncing}
                      onClick={handleTestGasConnection}
                      className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-blue-700 dark:text-blue-200 bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/35 hover:bg-blue-100 dark:hover:bg-blue-600/30 disabled:opacity-50 flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${gasTesting ? 'animate-spin' : ''}`} />
                      <span>{gasTesting ? 'กำลังทดสอบ...' : 'ทดสอบการเชื่อมต่อ Sheet & Drive'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={gasTesting || gasSyncing}
                      onClick={handleSyncAllToGas}
                      className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-600/20 border border-emerald-200 dark:border-emerald-500/35 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 disabled:opacity-50 flex items-center gap-1.5"
                    >
                      <Upload className={`w-3.5 h-3.5 ${gasSyncing ? 'animate-pulse' : ''}`} />
                      <span>{gasSyncing ? 'กำลังซิงค์ข้อมูล...' : 'ซิงค์ผลงานทั้งหมดเข้า Sheet & Drive ตอนนี้'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGasFile('Code.gs');
                        setTab('gas');
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1.5"
                    >
                      <Code2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>เปิดดู Code.gs ล่าสุด</span>
                    </button>
                  </div>

                  {gasTestResult && (
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                        gasTestResult.ok
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-500/10 border-rose-300 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {gasTestResult.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                      )}
                      <div className="space-y-1">
                        <div>{gasTestResult.message}</div>
                        {gasTestResult.spreadsheetUrl && (
                          <a
                            href={gasTestResult.spreadsheetUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 underline"
                          >
                            <span>เปิดไฟล์ Google Sheets</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {!gasTestResult && settingsForm.gasLastSyncError && (
                    <div className="p-3 rounded-xl border bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                      <span>บันทึกล่าสุดพบปัญหาการซิงค์: {settingsForm.gasLastSyncError}</span>
                    </div>
                  )}

                  <ol className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1 list-decimal list-inside pt-1 border-t border-slate-200 dark:border-white/10">
                    <li>คัดลอกไฟล์ <code className="text-slate-900 dark:text-slate-200">Code.gs</code> เวอร์ชันล่าสุด (ที่มีฟังก์ชัน <code className="text-slate-900 dark:text-slate-200">doPost</code>) จากแท็บ <strong>โค้ด Google Apps Script</strong> ไปวางทับใน Apps Script แล้วกด Save</li>
                    <li>รันฟังก์ชัน <code className="text-slate-900 dark:text-slate-200">setupDatabaseAndDrive</code> 1 ครั้งเพื่ออนุญาตสิทธิ์ Google Sheets และ Google Drive</li>
                    <li>กด <strong>Deploy &gt; Manage deployments &gt; รูปดินสอ (Edit) &gt; เลือก Version: New version</strong> (หรือ New deployment) ตั้ง <strong>Execute as: Me</strong> และ <strong>Who has access: Anyone</strong> แล้วกด Deploy เพื่อรับ/อัปเดตลิงก์ <code className="text-slate-900 dark:text-slate-200">.../exec</code></li>
                    {overview?.runtimeInfo?.isServerless && !overview?.runtimeInfo?.hasEnvGasUrl && (
                      <li className="text-amber-700 dark:text-amber-300 font-medium">
                        สำคัญสำหรับ Vercel: หลังทดสอบผ่านแล้ว กรุณานำลิงก์ <code className="text-amber-900 dark:text-amber-200">.../exec</code> ไปเพิ่มเป็น Environment Variable ชื่อ <code className="text-amber-900 dark:text-amber-200">GAS_WEB_APP_URL</code> ในหน้า Vercel Project Settings แล้ว Redeploy เพื่อให้อัปโหลดไฟล์ขนาดเกิน 2.5 MB ตรงเข้า Google Drive ได้ทุกเซสชัน
                      </li>
                    )}
                  </ol>
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                    ขนาดไฟล์อัปโหลดสูงสุด (กำหนดคงที่ 500 MB)
                  </label>
                  <input
                    type="number"
                    value={500}
                    readOnly
                    className="w-full min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#070B16]/70 border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm tabular-nums cursor-not-allowed"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    ระบบกำหนดขนาดไฟล์วิดีโอสูงสุดคงที่ 500 MB อัตโนมัติ
                  </p>
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">สีหลักของเว็บไซต์</label>
                  <input
                    type="color"
                    value={settingsForm.primaryColor}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, primaryColor: e.target.value })
                    }
                    className="w-full h-[44px] px-2 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.submitOpen}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, submitOpen: e.target.checked })
                    }
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span>เปิดรับการส่งผลงาน (Submit Open)</span>
                </label>

                <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.voteOpen}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, voteOpen: e.target.checked })
                    }
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span>เปิดระบบโหวต (Vote Open)</span>
                </label>

                <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.requireStudentVerification}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        requireStudentVerification: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span>ตรวจสอบรหัสนักเรียนกับฐานข้อมูล STUDENTS</span>
                </label>

                <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.autoAcademicYear}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        autoAcademicYear: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span>เปลี่ยนปีการศึกษาอัตโนมัติตามปฏิทินไทย (เริ่ม พ.ค.)</span>
                </label>

                <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.allowMultipleWorksPerYear}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        allowMultipleWorksPerYear: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span>อนุญาตให้นักเรียนส่งได้มากกว่า 1 ผลงานต่อปีการศึกษา</span>
                </label>
              </div>

              <button
                type="submit"
                className="min-h-[46px] px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500"
              >
                บันทึกการตั้งค่า
              </button>
            </form>
          )}

          {/* Tab 5: Google Apps Script 9 Deliverables Viewer & Zip Export */}
          {tab === 'gas' && (
            <div className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-6 space-y-5 shadow-sm dark:shadow-none">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Code2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <span>โค้ดสำหรับติดตั้งบน Google Apps Script (ครบ 9 ไฟล์)</span>
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    เชื่อมต่อ Google Drive โฟลเดอร์ Activities (1ikqFLptKFxL9mzb1jZW75sxDWJrGL41d) และ Google Sheets ทั้ง 4 ชีต
                  </p>
                </div>

                <a
                  href="/api/gas/download-zip"
                  className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>ดาวน์โหลดทั้ง 9 ไฟล์ (.ZIP)</span>
                </a>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-4 space-y-1.5">
                  {gasFiles.map((file) => (
                    <button
                      key={file.filename}
                      type="button"
                      onClick={() => setSelectedGasFile(file.filename)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors ${
                        selectedGasFile === file.filename
                          ? 'bg-blue-50 dark:bg-blue-600/15 border-blue-400 dark:border-blue-500/40 text-blue-950 dark:text-white'
                          : 'bg-slate-50 dark:bg-[#070B16] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/25'
                      }`}
                    >
                      <div className="font-mono-tabular text-xs font-semibold">{file.filename}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {file.description}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="lg:col-span-8 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden flex flex-col">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-semibold text-blue-600 dark:text-blue-400">
                      {selectedGasFile}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(currentGasContent);
                        onSuccessToast(`คัดลอกโค้ดไฟล์ ${selectedGasFile} แล้ว`);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-white/5 hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-transparent flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>คัดลอกโค้ด</span>
                    </button>
                  </div>
                  <pre className="p-4 text-xs font-mono-tabular text-slate-800 dark:text-slate-200 overflow-auto max-h-[540px] leading-relaxed">
                    {currentGasContent}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Edit Work Modal */}
      {editingWork && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditWork}
            className="w-full max-w-lg bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/15 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">แก้ไขข้อมูลผลงาน ({editingWork.workId})</h3>
              <button
                type="button"
                onClick={() => setEditingWork(null)}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">ชื่อผลงาน</label>
                <input
                  type="text"
                  required
                  value={editingWork.workTitle}
                  onChange={(e) => setEditingWork({ ...editingWork, workTitle: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">ชื่อผู้ส่ง</label>
                  <input
                    type="text"
                    required
                    value={editingWork.studentName}
                    onChange={(e) => setEditingWork({ ...editingWork, studentName: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">ห้องเรียน</label>
                  <input
                    type="text"
                    required
                    value={editingWork.room}
                    onChange={(e) => setEditingWork({ ...editingWork, room: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">คำอธิบาย</label>
                <textarea
                  rows={3}
                  value={editingWork.description}
                  onChange={(e) => setEditingWork({ ...editingWork, description: e.target.value })}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingWork(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl text-sm text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="min-h-[42px] px-5 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500"
              >
                บันทึกการแก้ไข
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
