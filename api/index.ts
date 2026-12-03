import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import multer from 'multer';
import JSZip from 'jszip';
import dotenv from 'dotenv';

dotenv.config();

const execFileAsync = promisify(execFile);

const ROOT_DIR = process.cwd();
const IS_SERVERLESS = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NOW_REGION
);

function isDirWritable(dirPath: string): boolean {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.write-probe-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

const BUNDLED_DATA_DIR = path.join(ROOT_DIR, 'data');
const BUNDLED_DB_FILE = path.join(BUNDLED_DATA_DIR, 'showcase-db.json');
const DATA_DIR = !IS_SERVERLESS && isDirWritable(BUNDLED_DATA_DIR)
  ? BUNDLED_DATA_DIR
  : '/tmp/showcase-data';
const DB_FILE = path.join(DATA_DIR, 'showcase-db.json');

const BUNDLED_UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
const UPLOADS_DIR = !IS_SERVERLESS && isDirWritable(BUNDLED_UPLOADS_DIR)
  ? BUNDLED_UPLOADS_DIR
  : '/tmp/showcase-uploads';

const GAS_DIR = path.join(ROOT_DIR, 'gas');

const FIXED_DRIVE_FOLDER_ID = '1ikqFLptKFxL9mzb1jZW75sxDWJrGL41d';
const FIXED_SPREADSHEET_ID = '13H0F7mRSHKw2HVy2ouVWDiRnuV6-bO0f9HSGuHjUbbQ';
const FIXED_GAS_WEB_APP_URL =
  'https://script.google.com/macros/s/AKfycbwac9fS6Lenu9s8TyLBMoBFvGlL26PSTmkpzaXfGCWSZxCJeWnWxLt_5eWdm9sKghZz/exec';
const FIXED_MAX_FILE_SIZE_MB = 500;

function getOrCreateLocalSessionSecret(): string {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const secretFile = path.join(DATA_DIR, '.session-secret');
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf-8').trim();
      if (/^[a-f0-9]{64}$/.test(existing)) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  (IS_SERVERLESS
    ? crypto
        .createHash('sha256')
        .update(
          `${process.env.ADMIN_PASSCODE || 'showcase-serverless'}:${process.env.VERCEL_PROJECT_ID || process.env.GAS_WEB_APP_URL || FIXED_GAS_WEB_APP_URL}`
        )
        .digest('hex')
    : getOrCreateLocalSessionSecret());

export type ClassLevel = 'ม.1' | 'ม.2' | 'ม.3' | 'ม.4' | 'ม.5' | 'ม.6';
export type WorkStatus = 'Pending' | 'Approved' | 'Rejected';

export interface WorkRecord {
  workId: string;
  studentId: string;
  studentName: string;
  classLevel: ClassLevel;
  room: string;
  academicYear: string;
  workTitle: string;
  description: string;
  members: string;
  videoUrl: string;
  thumbnailUrl: string;
  voteCount: number;
  status: WorkStatus;
  submitDate: string;
  driveFolderPath: string;
  fileSizeBytes?: number;
}

export interface VoteRecord {
  voteId: string;
  studentId: string;
  workId: string;
  academicYear: string;
  voteDate: string;
  voteStatus: 'Valid' | 'Void';
}

export interface StudentRecord {
  studentId: string;
  studentName: string;
  classLevel: ClassLevel;
  room: string;
  academicYear: string;
  activeStatus: 'Active' | 'Inactive';
}

export interface SystemSettings {
  siteName: string;
  currentAcademicYear: string;
  autoAcademicYear: boolean;
  driveFolderId: string;
  spreadsheetId: string;
  gasWebAppUrl?: string;
  gasLastSyncAt?: string;
  gasLastSyncError?: string;
  maxFileSizeMB: number;
  submitOpen: boolean;
  voteOpen: boolean;
  primaryColor: string;
  requireStudentVerification: boolean;
  allowMultipleWorksPerYear: boolean;
}

export interface DatabaseSchema {
  works: WorkRecord[];
  votes: VoteRecord[];
  students: StudentRecord[];
  settings: SystemSettings;
  adminCredential: { hash: string; salt: string } | null;
  siteViews?: number;
}

class AsyncMutex {
  private queue: Array<() => void> = [];
  private locked = false;

  async runExclusive<T>(fn: () => Promise<T> | T): Promise<T> {
    if (this.locked) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.locked = true;
    try {
      return await fn();
    } finally {
      const next = this.queue.shift();
      if (next) {
        next();
      } else {
        this.locked = false;
      }
    }
  }
}

const dbLock = new AsyncMutex();

export function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function sanitizeSegment(input: string): string {
  return String(input || '')
    .trim()
    .replace(/[^a-zA-Z0-9._\-\u0E00-\u0E7F ]/g, '')
    .replace(/\.\./g, '')
    .slice(0, 64);
}

function getThaiAcademicYear(date = new Date()): string {
  const ceYear = date.getFullYear();
  const month = date.getMonth() + 1; // 1-12 (May = 5)
  const beYear = month >= 5 ? ceYear + 543 : ceYear + 542;
  return String(beYear);
}

function getEffectiveAcademicYear(settings: SystemSettings): string {
  if (settings.autoAcademicYear) {
    return getThaiAcademicYear();
  }
  return settings.currentAcademicYear || getThaiAcademicYear();
}

function buildSafeDriveFolderPath(year: string, room: string): string {
  const cleanYear = sanitizeSegment(year) || getThaiAcademicYear();
  const cleanRoom = sanitizeSegment(room) || 'M1.1';
  return `Activities/1. ผลงานปี ${cleanYear}/2. ห้องเรียน ${cleanRoom}`;
}

function isValidGoogleResourceId(id?: string): boolean {
  const clean = String(id || '').trim();
  return /^[A-Za-z0-9_-]{15,120}$/.test(clean);
}

function applySettingsDefaults(settings: SystemSettings): SystemSettings {
  const envGasUrl = (process.env.GAS_WEB_APP_URL || '').trim();
  const envSpreadsheetId = (process.env.SPREADSHEET_ID || '').trim();
  const envDriveFolderId = (process.env.DRIVE_FOLDER_ID || '').trim();

  if (typeof settings.autoAcademicYear !== 'boolean') {
    settings.autoAcademicYear = true;
  }

  const defaultDriveId = isValidGoogleResourceId(envDriveFolderId)
    ? envDriveFolderId
    : FIXED_DRIVE_FOLDER_ID;
  if (!isValidGoogleResourceId(settings.driveFolderId)) {
    settings.driveFolderId = defaultDriveId;
  }

  const defaultSheetId = isValidGoogleResourceId(envSpreadsheetId)
    ? envSpreadsheetId
    : FIXED_SPREADSHEET_ID;
  if (
    !isValidGoogleResourceId(settings.spreadsheetId) ||
    settings.spreadsheetId === 'GOOGLE_SHEETS_ID_CONNECTED_VIA_GAS' ||
    settings.spreadsheetId.trim() === settings.driveFolderId.trim()
  ) {
    settings.spreadsheetId = defaultSheetId;
  }

  const defaultGasUrl = isValidGasUrl(envGasUrl) ? envGasUrl : FIXED_GAS_WEB_APP_URL;
  if (typeof settings.gasWebAppUrl !== 'string' || !isValidGasUrl(settings.gasWebAppUrl)) {
    settings.gasWebAppUrl = defaultGasUrl;
  }

  settings.maxFileSizeMB = FIXED_MAX_FILE_SIZE_MB;

  return settings;
}

function createInitialDatabase(): DatabaseSchema {
  const starterStudents: StudentRecord[] = [];

  const starterWorks: WorkRecord[] = [];

  const starterVotes: VoteRecord[] = [];

  const db: DatabaseSchema = {
    works: starterWorks,
    votes: starterVotes,
    students: starterStudents,
    settings: applySettingsDefaults({
      siteName: 'Student Video Showcase',
      currentAcademicYear: getThaiAcademicYear(),
      autoAcademicYear: true,
      driveFolderId: FIXED_DRIVE_FOLDER_ID,
      spreadsheetId: FIXED_SPREADSHEET_ID,
      gasWebAppUrl: FIXED_GAS_WEB_APP_URL,
      maxFileSizeMB: FIXED_MAX_FILE_SIZE_MB,
      submitOpen: true,
      voteOpen: true,
      primaryColor: '#2563EB',
      requireStudentVerification: true,
      allowMultipleWorksPerYear: false,
    }),
    adminCredential: null,
    siteViews: 0,
  };

  reconcileVoteCounts(db);
  return db;
}

function reconcileVoteCounts(db: DatabaseSchema) {
  const counts = new Map<string, number>();
  for (const vote of db.votes) {
    if (vote.voteStatus === 'Valid') {
      counts.set(vote.workId, (counts.get(vote.workId) || 0) + 1);
    }
  }
  for (const work of db.works) {
    work.voteCount = counts.get(work.workId) || 0;
  }
}

function readDb(): DatabaseSchema {
  ensureDir(DATA_DIR);
  if (!fs.existsSync(DB_FILE)) {
    if (BUNDLED_DB_FILE !== DB_FILE && fs.existsSync(BUNDLED_DB_FILE)) {
      const seededRaw = fs.readFileSync(BUNDLED_DB_FILE, 'utf-8');
      const seeded = JSON.parse(seededRaw) as DatabaseSchema;
      if (seeded.settings) {
        applySettingsDefaults(seeded.settings);
      }
      reconcileVoteCounts(seeded);
      writeDb(seeded);
      return seeded;
    }
    const initial = createInitialDatabase();
    writeDb(initial);
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  const parsed = JSON.parse(raw) as DatabaseSchema;
  if (parsed.settings) {
    applySettingsDefaults(parsed.settings);
  }
  reconcileVoteCounts(parsed);
  return parsed;
}

function writeDb(db: DatabaseSchema) {
  ensureDir(DATA_DIR);
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

function toPublicWork(work: WorkRecord) {
  return {
    workId: work.workId,
    studentName: work.studentName,
    classLevel: work.classLevel,
    room: work.room,
    academicYear: work.academicYear,
    workTitle: work.workTitle,
    description: work.description,
    members: work.members,
    videoUrl: work.videoUrl,
    thumbnailUrl: work.thumbnailUrl,
    voteCount: work.voteCount,
    status: work.status,
    submitDate: work.submitDate,
    driveFolderPath: work.driveFolderPath,
  };
}

function toPublicSettings(db: DatabaseSchema) {
  const effectiveYear = getEffectiveAcademicYear(db.settings);
  const yearsSet = new Set<string>([effectiveYear, '2568', '2569']);
  const roomsSet = new Set<string>();
  for (const w of db.works) {
    yearsSet.add(w.academicYear);
    if (w.room) roomsSet.add(w.room);
  }
  for (const s of db.students) {
    yearsSet.add(s.academicYear);
    if (s.room) roomsSet.add(s.room);
  }
  return {
    siteName: db.settings.siteName,
    currentAcademicYear: effectiveYear,
    autoAcademicYear: Boolean(db.settings.autoAcademicYear),
    maxFileSizeMB: db.settings.maxFileSizeMB,
    submitOpen: db.settings.submitOpen,
    voteOpen: db.settings.voteOpen,
    primaryColor: db.settings.primaryColor,
    requireStudentVerification: db.settings.requireStudentVerification,
    allowMultipleWorksPerYear: db.settings.allowMultipleWorksPerYear,
    availableYears: Array.from(yearsSet).sort((a, b) => b.localeCompare(a)),
    availableRooms: Array.from(roomsSet).sort(),
  };
}

function isValidGasUrl(url: string): boolean {
  const clean = String(url || '').trim();
  return /^https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/[A-Za-z0-9_-]+\/exec(?:\?.*)?$/.test(clean);
}

function normalizeSpreadsheetIdForGas(spreadsheetId?: string, driveFolderId?: string): string {
  const clean = String(spreadsheetId || '').trim();
  const folder = String(driveFolderId || '').trim();
  if (!clean || clean === 'GOOGLE_SHEETS_ID_CONNECTED_VIA_GAS' || (folder && clean === folder)) {
    return '';
  }
  return clean;
}

function describeGasHtmlResponse(finalUrl: string, html: string): string {
  const lower = html.toLowerCase();
  if (
    finalUrl.includes('accounts.google.com') ||
    lower.includes('servicelogin') ||
    lower.includes('sign in - google accounts')
  ) {
    return 'Google Apps Script ติดหน้าล็อกอิน Google — กรุณาตั้งค่า Deploy > Manage deployments > แก้ไข "Who has access" เป็น "Anyone" (ทุกคน) แล้วกด Deploy';
  }
  if (lower.includes('doPost'.toLowerCase()) && (lower.includes('not found') || lower.includes('ไม่พบ'))) {
    return 'Google Apps Script ยังใช้โค้ดเวอร์ชันเก่าที่ไม่มีฟังก์ชัน doPost — กรุณาคัดลอก Code.gs ล่าสุดไปวางทับ แล้วกด Deploy > Manage deployments > รูปดินสอ > เลือก Version: "New version" > Deploy';
  }
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : '';
  const plain = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const detail = [title, plain].filter(Boolean).join(' — ');
  return `Google Apps Script ตอบกลับเป็นหน้า HTML (${detail || 'โปรดตรวจสอบการ Deploy เป็น Web app แบบ Anyone และใช้ Code.gs เวอร์ชันล่าสุด'})`;
}

async function callGasBridge(
  gasWebAppUrl: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  if (!isValidGasUrl(gasWebAppUrl)) {
    throw new Error('URL ของ Google Apps Script ไม่ถูกต้อง (ต้องเป็นลิงก์ .../exec)');
  }
  const res = await fetch(gasWebAppUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  const text = await res.text();
  if (!text || text.trim().startsWith('<')) {
    throw new Error(describeGasHtmlResponse(res.url || '', text || ''));
  }
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('ไม่สามารถอ่านผลลัพธ์ JSON จาก Google Apps Script ได้');
  }
  if (json.success === false) {
    throw new Error(String(json.error || 'Google Apps Script แจ้งข้อผิดพลาด'));
  }
  return json;
}

async function uploadFileToDriveResumable(uploadUrl: string, filePath: string): Promise<string> {
  const totalSize = fs.statSync(filePath).size;
  const chunkSize = 8 * 1024 * 1024;
  const fd = fs.openSync(filePath, 'r');
  let offset = 0;

  try {
    while (offset < totalSize) {
      const length = Math.min(chunkSize, totalSize - offset);
      const buf = Buffer.allocUnsafe(length);
      fs.readSync(fd, buf, 0, length, offset);
      const end = offset + length - 1;

      const res = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(length),
          'Content-Range': `bytes ${offset}-${end}/${totalSize}`,
        },
        body: buf,
      });

      if (res.status === 308) {
        offset += length;
        continue;
      }

      if (res.ok) {
        const data = (await res.json()) as { id?: string };
        if (!data.id) {
          throw new Error('Google Drive ไม่ได้ส่ง File ID กลับมา');
        }
        return data.id;
      }

      const errText = await res.text().catch(() => '');
      throw new Error(`อัปโหลดไฟล์เข้า Google Drive ไม่สำเร็จ (HTTP ${res.status}): ${errText.slice(0, 150)}`);
    }
    throw new Error('อัปโหลดไฟล์เข้า Google Drive ไม่สมบูรณ์');
  } finally {
    fs.closeSync(fd);
  }
}

function resolveLocalAssetPath(urlPath: string): string | null {
  if (!urlPath) return null;
  if (urlPath.startsWith('/uploads/')) {
    const rel = urlPath.replace(/^\/uploads\//, '');
    const resolved = path.resolve(UPLOADS_DIR, rel);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      return resolved;
    }
    if (BUNDLED_UPLOADS_DIR !== UPLOADS_DIR) {
      const bundledResolved = path.resolve(BUNDLED_UPLOADS_DIR, rel);
      if (bundledResolved.startsWith(BUNDLED_UPLOADS_DIR + path.sep) && fs.existsSync(bundledResolved)) {
        return bundledResolved;
      }
    }
  }
  if (urlPath.startsWith('/src/assets/')) {
    const rel = urlPath.replace(/^\//, '');
    const resolved = path.resolve(ROOT_DIR, rel);
    const assetsRoot = path.resolve(ROOT_DIR, 'src/assets');
    if (resolved.startsWith(assetsRoot + path.sep) && fs.existsSync(resolved)) {
      return resolved;
    }
    const distResolved = path.resolve(ROOT_DIR, 'dist', rel);
    const distAssetsRoot = path.resolve(ROOT_DIR, 'dist/src/assets');
    if (distResolved.startsWith(distAssetsRoot + path.sep) && fs.existsSync(distResolved)) {
      return distResolved;
    }
  }
  return null;
}

async function recordGasSyncResult(errorMsg: string) {
  await dbLock.runExclusive(() => {
    const db = readDb();
    db.settings.gasLastSyncAt = new Date().toISOString();
    db.settings.gasLastSyncError = errorMsg;
    writeDb(db);
  });
}

async function syncSingleWorkToGas(
  work: WorkRecord,
  settings: SystemSettings,
  uploadedDriveFileId?: string
) {
  if (!settings.gasWebAppUrl || !isValidGasUrl(settings.gasWebAppUrl)) return;

  const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(settings.spreadsheetId, settings.driveFolderId);

  try {
    const payload: Record<string, unknown> = {
      action: 'syncWork',
      spreadsheetId: cleanSpreadsheetId,
      driveFolderId: settings.driveFolderId,
      work,
    };

    if (uploadedDriveFileId) {
      payload.uploadedVideoFileId = uploadedDriveFileId;
    } else {
      const localVideoPath = resolveLocalAssetPath(work.videoUrl);
      if (localVideoPath) {
        const videoSize = fs.statSync(localVideoPath).size;
        if (videoSize > 0 && videoSize <= 18 * 1024 * 1024) {
          payload.videoBase64 = fs.readFileSync(localVideoPath).toString('base64');
        } else if (videoSize > 18 * 1024 * 1024) {
          const initResp = await callGasBridge(settings.gasWebAppUrl, {
            action: 'initDriveUpload',
            spreadsheetId: cleanSpreadsheetId,
            driveFolderId: settings.driveFolderId,
            academicYear: work.academicYear,
            room: work.room,
            workId: work.workId,
            fileSize: videoSize,
          });
          const uploadUrl = String(initResp.uploadUrl || '');
          if (uploadUrl) {
            payload.uploadedVideoFileId = await uploadFileToDriveResumable(uploadUrl, localVideoPath);
          }
        }
      }
    }

    const localThumbPath = resolveLocalAssetPath(work.thumbnailUrl);
    if (localThumbPath) {
      const thumbSize = fs.statSync(localThumbPath).size;
      if (thumbSize > 0 && thumbSize <= 5 * 1024 * 1024) {
        const ext = path.extname(localThumbPath).toLowerCase();
        payload.thumbBase64 = fs.readFileSync(localThumbPath).toString('base64');
        payload.thumbMime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      }
    }

    const syncResp = await callGasBridge(settings.gasWebAppUrl, payload);
    await dbLock.runExclusive(() => {
      const db = readDb();
      const target = db.works.find((item) => item.workId === work.workId);
      if (target) {
        if (typeof syncResp.videoUrl === 'string' && syncResp.videoUrl.includes('drive.google.com')) {
          target.videoUrl = syncResp.videoUrl;
        }
        if (typeof syncResp.thumbnailUrl === 'string' && syncResp.thumbnailUrl.includes('drive.google.com')) {
          target.thumbnailUrl = syncResp.thumbnailUrl;
        }
      }
      db.settings.gasLastSyncAt = new Date().toISOString();
      db.settings.gasLastSyncError = '';
      writeDb(db);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await recordGasSyncResult(msg);
    throw err;
  }
}

async function syncVoteToGas(vote: VoteRecord, voteCount: number, settings: SystemSettings) {
  if (!settings.gasWebAppUrl || !isValidGasUrl(settings.gasWebAppUrl)) return;
  const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(settings.spreadsheetId, settings.driveFolderId);

  try {
    await callGasBridge(settings.gasWebAppUrl, {
      action: 'syncVote',
      spreadsheetId: cleanSpreadsheetId,
      driveFolderId: settings.driveFolderId,
      vote,
      voteCount,
    });
    await recordGasSyncResult('');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await recordGasSyncResult(msg);
    throw err;
  }
}

function runBackgroundOrAwait(task: () => Promise<void>, label: string): Promise<void> | void {
  const promise = task().catch((err) => {
    console.error(`${label}:`, err);
  });
  if (IS_SERVERLESS) {
    return promise;
  }
}

let lastGasPullAt = 0;

async function pullStateFromGasIfNeeded(force = false): Promise<void> {
  if (!IS_SERVERLESS) return;
  const now = Date.now();
  if (!force && now - lastGasPullAt < 30_000) return;

  const currentDb = readDb();
  const gasUrl = currentDb.settings.gasWebAppUrl || '';
  if (!gasUrl || !isValidGasUrl(gasUrl)) return;

  lastGasPullAt = now;
  const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(
    currentDb.settings.spreadsheetId,
    currentDb.settings.driveFolderId
  );

  try {
    const resp = await callGasBridge(gasUrl, {
      action: 'exportAll',
      spreadsheetId: cleanSpreadsheetId,
      driveFolderId: currentDb.settings.driveFolderId,
    });
    const remoteWorks = Array.isArray(resp.works) ? resp.works : null;
    const remoteVotes = Array.isArray(resp.votes) ? resp.votes : null;
    if (!remoteWorks) return;

    await dbLock.runExclusive(() => {
      const db = readDb();
      const validClasses: ClassLevel[] = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
      const validStatuses: WorkStatus[] = ['Pending', 'Approved', 'Rejected'];
      const syncedWorks: WorkRecord[] = [];
      for (const raw of remoteWorks) {
        const item = raw as Record<string, unknown>;
        const workId = String(item.workId || '').trim();
        if (!workId) continue;
        const cls = String(item.classLevel || 'ม.3').trim() as ClassLevel;
        const st = String(item.status || 'Pending').trim() as WorkStatus;
        const academicYear = sanitizeSegment(String(item.academicYear || getEffectiveAcademicYear(db.settings)));
        const room = sanitizeSegment(String(item.room || 'M1.1'));
        syncedWorks.push({
          workId,
          studentId: String(item.studentId || ''),
          studentName: String(item.studentName || ''),
          classLevel: validClasses.includes(cls) ? cls : 'ม.3',
          room: room || 'M1.1',
          academicYear: academicYear || getEffectiveAcademicYear(db.settings),
          workTitle: String(item.workTitle || ''),
          description: String(item.description || ''),
          members: String(item.members || ''),
          videoUrl: String(item.videoUrl || ''),
          thumbnailUrl: String(item.thumbnailUrl || '/src/assets/images/thumb_sci_fi_alley_1795749966079.jpg'),
          voteCount: Number(item.voteCount || 0),
          status: validStatuses.includes(st) ? st : 'Pending',
          submitDate: String(item.submitDate || new Date().toISOString()),
          driveFolderPath: buildSafeDriveFolderPath(academicYear, room),
        });
      }
      db.works = syncedWorks;

      if (remoteVotes) {
        const syncedVotes: VoteRecord[] = [];
        for (const raw of remoteVotes) {
          const item = raw as Record<string, unknown>;
          const voteId = String(item.voteId || '').trim();
          const workId = String(item.workId || '').trim();
          if (!voteId || !workId) continue;
          syncedVotes.push({
            voteId,
            studentId: String(item.studentId || ''),
            workId,
            academicYear: String(item.academicYear || ''),
            voteDate: String(item.voteDate || new Date().toISOString()),
            voteStatus: item.voteStatus === 'Void' ? 'Void' : 'Valid',
          });
        }
        db.votes = syncedVotes;
      }

      reconcileVoteCounts(db);
      writeDb(db);
    });
  } catch {
    // Keep existing local snapshot if GAS script request temporarily fails
  }
}

async function generateStarterVideosIfNeeded() {
  if (IS_SERVERLESS) return;
  const db = readDb();
  for (const work of db.works) {
    if (!work.videoUrl.startsWith('/uploads/')) continue;
    const relPath = work.videoUrl.replace(/^\/uploads\//, '');
    const fullVideoPath = path.join(UPLOADS_DIR, relPath);
    if (fs.existsSync(fullVideoPath)) continue;

    ensureDir(path.dirname(fullVideoPath));
    const thumbRel = work.thumbnailUrl.replace(/^\//, '');
    const sourceImage = path.join(ROOT_DIR, thumbRel);
    if (!fs.existsSync(sourceImage)) continue;

    try {
      await execFileAsync('ffmpeg', [
        '-y',
        '-loop', '1',
        '-i', sourceImage,
        '-f', 'lavfi',
        '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
        '-t', '4',
        '-vf', 'scale=800:600,zoompan=z=\'min(zoom+0.0015,1.15)\':d=100:s=640x480',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-shortest',
        '-movflags', '+faststart',
        fullVideoPath,
      ]);
    } catch {
      // Skip silently if ffmpeg is unavailable
    }
  }
}

function hashPassword(password: string, salt?: string) {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, useSalt, 64).toString('hex');
  return { hash, salt: useSalt };
}

function verifyPassword(password: string, stored: { hash: string; salt: string }): boolean {
  const candidate = crypto.scryptSync(password, stored.salt, 64);
  const target = Buffer.from(stored.hash, 'hex');
  if (candidate.length !== target.length) return false;
  return crypto.timingSafeEqual(candidate, target);
}

function verifyEnvPasscode(candidate: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(a, b);
}

function issueAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + 1000 * 60 * 60 * 12,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'ไม่มีสิทธิ์เข้าถึง กรุณาเข้าสู่ระบบผู้ดูแลระบบ' });
    return;
  }
  next();
}

const GAS_FILE_MANIFEST: Array<{ filename: string; description: string }> = [
  { filename: 'Code.gs', description: 'Google Apps Script Backend (Drive, Sheets, LockService Voting, Admin API)' },
  { filename: 'Index.html', description: 'หน้าแรกและ Dashboard พร้อมสถิติและ Top 10' },
  { filename: 'Submit.html', description: 'หน้าส่งผลงานวิดีโอ MP4 และภาพหน้าปก' },
  { filename: 'Gallery.html', description: 'หน้าคลังผลงานทั้งหมด พร้อมตัวกรองหลายเงื่อนไข' },
  { filename: 'HallOfFame.html', description: 'หน้าหอเกียรติยศ Yearly Top 10 และ All-Time Top 10' },
  { filename: 'Admin.html', description: 'หน้าผู้ดูแลระบบ จัดการผลงาน นักเรียน โหวต และตั้งค่า' },
  { filename: 'Style.html', description: 'สไตล์ CSS Dark Navy / Electric Blue / Purple Accent' },
  { filename: 'JavaScript.html', description: 'Client-side JavaScript, Modals, Vote Lock และ XSS Protection' },
  { filename: 'README.md', description: 'คู่มือการติดตั้ง Google Sheets, Drive, Apps Script และการทดสอบ' },
];

export function createShowcaseApp() {
  ensureDir(DATA_DIR);
  ensureDir(UPLOADS_DIR);

  const app = express();
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });
  app.use(express.json({ limit: '4mb' }));
  app.use(express.text({ type: 'text/plain', limit: '4mb' }));
  app.use(express.urlencoded({ extended: true, limit: '4mb' }));

  // Serve uploaded videos & thumbnails cleanly (mutable runtime dir first, bundled fallback second)
  app.use('/uploads', express.static(UPLOADS_DIR));
  if (BUNDLED_UPLOADS_DIR !== UPLOADS_DIR && fs.existsSync(BUNDLED_UPLOADS_DIR)) {
    app.use('/uploads', express.static(BUNDLED_UPLOADS_DIR));
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      runtime: IS_SERVERLESS ? 'serverless' : 'node',
      timestamp: new Date().toISOString(),
    });
  });

  // Track unique session page visits for visitor count
  app.post('/api/visit', async (_req, res) => {
    const totalViews = await dbLock.runExclusive(() => {
      const db = readDb();
      db.siteViews = (typeof db.siteViews === 'number' && Number.isFinite(db.siteViews) ? db.siteViews : 0) + 1;
      writeDb(db);
      return db.siteViews;
    });
    res.json({ totalViews });
  });

  // Public Dashboard
  app.get('/api/dashboard', async (_req, res) => {
    await pullStateFromGasIfNeeded();
    const db = readDb();
    const approved = db.works.filter((w) => w.status === 'Approved');
    const currentYear = getEffectiveAcademicYear(db.settings);
    const creatorsSet = new Set(approved.map((w) => `${w.studentId}-${w.academicYear}`));
    const validVotes = db.votes.filter((v) => v.voteStatus === 'Valid');
    const totalVotes = validVotes.length;
    const totalViews = typeof db.siteViews === 'number' && Number.isFinite(db.siteViews) ? db.siteViews : 0;

    // Weekly votes (last 7 days)
    const weekCutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const weeklyVoteMap = new Map<string, number>();
    for (const v of validVotes) {
      const t = Date.parse(v.voteDate);
      if (!Number.isNaN(t) && t >= weekCutoffMs) {
        weeklyVoteMap.set(v.workId, (weeklyVoteMap.get(v.workId) || 0) + 1);
      }
    }

    const weeklyPopularWorks = [...approved]
      .map((w) => ({
        ...toPublicWork(w),
        weeklyVoteCount: weeklyVoteMap.get(w.workId) || 0,
      }))
      .sort(
        (a, b) =>
          (b.weeklyVoteCount || 0) - (a.weeklyVoteCount || 0) ||
          b.voteCount - a.voteCount ||
          b.submitDate.localeCompare(a.submitDate)
      )
      .slice(0, 12);

    const popularWorks = [...approved]
      .sort((a, b) => b.voteCount - a.voteCount || b.submitDate.localeCompare(a.submitDate))
      .slice(0, 12)
      .map(toPublicWork);

    const featuredWork = popularWorks[0] || null;

    const latestWorks = [...approved]
      .sort((a, b) => b.submitDate.localeCompare(a.submitDate))
      .slice(0, 12)
      .map(toPublicWork);

    const heroWorks = approved
      .filter((w) => w.academicYear === currentYear)
      .sort((a, b) => b.submitDate.localeCompare(a.submitDate) || b.voteCount - a.voteCount)
      .map(toPublicWork);

    const yearlyTop10 = approved
      .filter((w) => w.academicYear === currentYear)
      .sort((a, b) => b.voteCount - a.voteCount || a.submitDate.localeCompare(b.submitDate))
      .slice(0, 10)
      .map(toPublicWork);

    const top10Works =
      yearlyTop10.length > 0
        ? yearlyTop10
        : [...approved]
            .sort((a, b) => b.voteCount - a.voteCount || a.submitDate.localeCompare(b.submitDate))
            .slice(0, 10)
            .map(toPublicWork);

    res.json({
      settings: toPublicSettings(db),
      stats: {
        totalWorks: approved.length,
        totalCreators: creatorsSet.size,
        totalVotes,
        totalViews,
        currentYear,
      },
      featuredWork,
      weeklyPopularWorks,
      popularWorks,
      latestWorks,
      yearlyTop10,
      heroWorks,
      top10Works,
    });
  });

  const tempUploadDir = path.join(UPLOADS_DIR, '_tmp');
  ensureDir(tempUploadDir);
  const upload = multer({
    dest: tempUploadDir,
    limits: { fileSize: 500 * 1024 * 1024 },
  });

  const CHUNK_SIZE_BYTES = 256 * 1024;

  const extractPayload = (req: Request): Record<string, unknown> => {
    if (req.method === 'GET') {
      if (typeof req.query.p === 'string') {
        try {
          return JSON.parse(Buffer.from(req.query.p, 'base64url').toString('utf8'));
        } catch {
          return {};
        }
      }
      if (typeof req.query.op === 'string') {
        return {
          kind: req.query.k,
          studentName: req.query.sn,
          studentId: req.query.sid,
          classLevel: req.query.cl,
          room: req.query.rm,
          academicYear: req.query.yr,
          workTitle: req.query.wt,
          description: req.query.ds,
          members: req.query.mb,
          fileName: req.query.fn,
          fileSize: req.query.fs,
          chunkSizeBytes: req.query.cs,
          uploadedVideoId: req.query.vid,
          uploadedThumbId: req.query.tid,
        };
      }
    }
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return {};
      }
    }
    return (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  };

  const validateVideoUploadRequest = (
    db: DatabaseSchema,
    body: Record<string, unknown>
  ):
    | {
        ok: true;
        studentName: string;
        studentId: string;
        classLevel: ClassLevel;
        room: string;
        academicYear: string;
        workTitle: string;
        description: string;
        fileName: string;
        fileSize: number;
      }
    | { ok: false; status: number; error: string } => {
    if (!db.settings.submitOpen) {
      return { ok: false, status: 403, error: 'ระบบปิดรับการส่งผลงานชั่วคราว' };
    }

    const studentName = String(body.studentName || '').trim();
    const studentId = String(body.studentId || '').trim();
    const classLevel = String(body.classLevel || '').trim() as ClassLevel;
    const room = sanitizeSegment(String(body.room || '').trim());
    const academicYear = sanitizeSegment(
      String(body.academicYear || getEffectiveAcademicYear(db.settings)).trim()
    );
    const workTitle = String(body.workTitle || '').trim();
    const description = String(body.description || '').trim();
    const fileName = String(body.fileName || '').trim();
    const fileSize = Number(body.fileSize || 0);

    const validClasses: ClassLevel[] = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
    if (
      !studentName ||
      !studentId ||
      !validClasses.includes(classLevel) ||
      !room ||
      !academicYear ||
      !workTitle ||
      !description
    ) {
      return { ok: false, status: 400, error: 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน' };
    }

    if (!fileName.toLowerCase().endsWith('.mp4')) {
      return { ok: false, status: 400, error: 'รองรับเฉพาะไฟล์วิดีโอสกุล .MP4 เท่านั้น' };
    }

    const maxBytes = db.settings.maxFileSizeMB * 1024 * 1024;
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > maxBytes) {
      return {
        ok: false,
        status: 400,
        error: `ขนาดไฟล์วิดีโอเกินกำหนดสูงสุด (${db.settings.maxFileSizeMB} MB)`,
      };
    }

    if (db.settings.requireStudentVerification) {
      const studentRecord = db.students.find(
        (s) => s.studentId === studentId && s.academicYear === academicYear
      );
      if (studentRecord) {
        if (studentRecord.activeStatus !== 'Active') {
          return {
            ok: false,
            status: 403,
            error: 'รหัสนักเรียนนี้ถูกระงับสิทธิ์การส่งผลงานชั่วคราว',
          };
        }
      } else if (!(/^\d{5}$/.test(studentId) && Number(studentId) >= 10000 && Number(studentId) <= 50000)) {
        return {
          ok: false,
          status: 403,
          error: `รหัสนักเรียน ${studentId} ไม่มีสิทธิ์ (กรุณากรอกรหัส 5 หลัก ตั้งแต่ 10000–50000 หรือรหัสที่มีในรายชื่อปีการศึกษา ${academicYear})`,
        };
      }
    }

    const sameTitleDup = db.works.some(
      (w) =>
        w.studentId === studentId &&
        w.academicYear === academicYear &&
        w.workTitle.trim().toLowerCase() === workTitle.toLowerCase()
    );
    if (sameTitleDup) {
      return {
        ok: false,
        status: 409,
        error: 'คุณได้ส่งผลงานชื่อนี้ในปีการศึกษานี้ไปแล้ว',
      };
    }

    if (!db.settings.allowMultipleWorksPerYear) {
      const alreadySubmitted = db.works.some(
        (w) => w.studentId === studentId && w.academicYear === academicYear && w.status !== 'Rejected'
      );
      if (alreadySubmitted) {
        return {
          ok: false,
          status: 409,
          error: `รหัสนักเรียน ${studentId} ได้ส่งผลงานในปีการศึกษา ${academicYear} แล้ว`,
        };
      }
    }

    return {
      ok: true,
      studentName,
      studentId,
      classLevel,
      room,
      academicYear,
      workTitle,
      description,
      fileName,
      fileSize,
    };
  };

  const createUploadSession = (
    body: Record<string, unknown>
  ): { status: number; body: Record<string, unknown> } => {
    const db = readDb();
    if (!db.settings.submitOpen) {
      return { status: 403, body: { error: 'ระบบปิดรับการส่งผลงานชั่วคราว' } };
    }

    const kind = String(body.kind || 'video');
    const fileName = String(body.fileName || '').trim();
    const fileSize = Number(body.fileSize || 0);
    const reqChunkSize = Number(body.chunkSizeBytes || CHUNK_SIZE_BYTES);
    const maxChunkSize = IS_SERVERLESS ? 2 * 1024 * 1024 : 1024 * 1024;
    const usedChunkSize =
      Number.isFinite(reqChunkSize) && reqChunkSize >= 1024 && reqChunkSize <= maxChunkSize
        ? Math.floor(reqChunkSize)
        : CHUNK_SIZE_BYTES;

    if (kind === 'thumb') {
      const lower = fileName.toLowerCase();
      if (!lower.endsWith('.jpg') && !lower.endsWith('.jpeg') && !lower.endsWith('.png') && !lower.endsWith('.webp')) {
        return { status: 400, body: { error: 'ภาพหน้าปกต้องเป็นไฟล์ JPG, PNG หรือ WebP เท่านั้น' } };
      }
      if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 5 * 1024 * 1024) {
        return { status: 400, body: { error: 'ขนาดภาพหน้าปกต้องไม่เกิน 5 MB' } };
      }
    } else {
      const check = validateVideoUploadRequest(db, body);
      if (!check.ok) {
        return { status: check.status, body: { error: check.error } };
      }
    }

    ensureDir(tempUploadDir);
    const cutoff = Date.now() - 60 * 60 * 1000;
    for (const entry of fs.readdirSync(tempUploadDir)) {
      if (!/^[a-f0-9]{32}$/.test(entry)) continue;
      const entryDir = path.join(tempUploadDir, entry);
      try {
        if (fs.statSync(entryDir).mtimeMs < cutoff) {
          fs.rmSync(entryDir, { recursive: true, force: true });
        }
      } catch {
        // ignore concurrent cleanup
      }
    }

    const uploadId = crypto.randomBytes(16).toString('hex');
    const sessionDir = path.resolve(tempUploadDir, uploadId);
    if (!sessionDir.startsWith(tempUploadDir + path.sep)) {
      return { status: 400, body: { error: 'ไม่สามารถสร้างเซสชันอัปโหลดได้' } };
    }
    ensureDir(sessionDir);
    fs.writeFileSync(
      path.join(sessionDir, 'meta.json'),
      JSON.stringify({ kind, fileName, fileSize, totalChunks: Math.ceil(fileSize / usedChunkSize), createdAt: Date.now() })
    );

    return {
      status: 200,
      body: {
        uploadId,
        chunkSizeBytes: usedChunkSize,
        serverless: IS_SERVERLESS,
      },
    };
  };

  const saveChunkBuffer = (
    uploadId: string,
    chunkIndex: number,
    chunkBuffer: Buffer | null
  ): { status: number; body: Record<string, unknown> } => {
    if (!/^[a-f0-9]{32}$/.test(uploadId) || !Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex > 200000) {
      return { status: 400, body: { error: 'ข้อมูลชิ้นส่วนไฟล์ไม่ถูกต้อง' } };
    }

    const sessionDir = path.resolve(tempUploadDir, uploadId);
    if (!sessionDir.startsWith(tempUploadDir + path.sep) || !fs.existsSync(sessionDir)) {
      return { status: 404, body: { error: 'ไม่พบเซสชันอัปโหลด กรุณาลองส่งใหม่อีกครั้ง' } };
    }

    if (!chunkBuffer || chunkBuffer.length === 0) {
      return { status: 400, body: { error: 'ไม่พบข้อมูลไฟล์ในชิ้นส่วนนี้' } };
    }

    const chunkPath = path.join(sessionDir, `chunk_${String(chunkIndex).padStart(5, '0')}.part`);
    fs.writeFileSync(chunkPath, chunkBuffer);
    return { status: 200, body: { ok: true, chunkIndex } };
  };

  const handleSessionInit = async (req: Request, res: Response) => {
    try {
      const result = createUploadSession(extractPayload(req));
      res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Upload init error:', err);
      res.status(500).json({ error: 'ไม่สามารถเริ่มต้นการอัปโหลดได้' });
    }
  };

  const maybeFormFields = (req: Request, res: Response, next: NextFunction) => {
    const ct = String(req.headers['content-type'] || '');
    if (ct.startsWith('multipart/form-data')) {
      upload.none()(req, res, next);
      return;
    }
    next();
  };

  const handleChunkPart = (req: Request, res: Response) => {
    const isRawBuffer = Buffer.isBuffer(req.body);
    const body = isRawBuffer ? {} : extractPayload(req);
    const uploadId = String(
      isRawBuffer ? req.query.uploadId || '' : req.method === 'GET' ? req.query.u || '' : body.uploadId || ''
    ).trim();
    const chunkIndex = Number(
      isRawBuffer ? req.query.chunkIndex : req.method === 'GET' ? req.query.i : body.chunkIndex
    );

    let chunkBuffer: Buffer | null = null;
    if (isRawBuffer) {
      chunkBuffer = req.body;
    } else if (req.method === 'GET' && typeof req.query.h === 'string' && req.query.h.length > 0) {
      chunkBuffer = Buffer.from(req.query.h, 'hex');
    } else if (req.method === 'GET' && typeof req.query.d === 'string' && req.query.d.length > 0) {
      const enc = req.query.e === 'base64' ? 'base64' : 'base64url';
      chunkBuffer = Buffer.from(req.query.d, enc);
    } else if (typeof body.data === 'string' && body.data.length > 0) {
      const enc = body.encoding === 'base64url' ? 'base64url' : 'base64';
      chunkBuffer = Buffer.from(body.data, enc);
    }

    const result = saveChunkBuffer(uploadId, chunkIndex, chunkBuffer);
    res.status(result.status).json(result.body);
  };

  const finalizeWorkSubmission = async (
    body: Record<string, unknown>,
    videoFile?: Express.Multer.File,
    thumbFile?: Express.Multer.File
  ): Promise<{ status: number; body: Record<string, unknown> }> => {
    const uploadedVideoId = String(body.uploadedVideoId || '').trim();
    const uploadedThumbId = String(body.uploadedThumbId || '').trim();
    let chunkSessionDir: string | null = null;
    let thumbSessionDir: string | null = null;

    if (uploadedVideoId && /^[a-f0-9]{32}$/.test(uploadedVideoId)) {
      const resolved = path.resolve(tempUploadDir, uploadedVideoId);
      if (resolved.startsWith(tempUploadDir + path.sep) && fs.existsSync(resolved)) {
        chunkSessionDir = resolved;
      }
    }
    if (uploadedThumbId && /^[a-f0-9]{32}$/.test(uploadedThumbId)) {
      const resolved = path.resolve(tempUploadDir, uploadedThumbId);
      if (resolved.startsWith(tempUploadDir + path.sep) && fs.existsSync(resolved)) {
        thumbSessionDir = resolved;
      }
    }

    const cleanupTemp = () => {
      if (videoFile && fs.existsSync(videoFile.path)) fs.unlinkSync(videoFile.path);
      if (thumbFile && fs.existsSync(thumbFile.path)) fs.unlinkSync(thumbFile.path);
      if (chunkSessionDir && fs.existsSync(chunkSessionDir)) {
        fs.rmSync(chunkSessionDir, { recursive: true, force: true });
      }
      if (thumbSessionDir && fs.existsSync(thumbSessionDir)) {
        fs.rmSync(thumbSessionDir, { recursive: true, force: true });
      }
    };

    try {
      const result = await dbLock.runExclusive(() => {
        const db = readDb();
        if (!db.settings.submitOpen) {
          return { status: 403, body: { error: 'ระบบปิดรับการส่งผลงานชั่วคราว' } };
        }

        const studentName = String(body.studentName || '').trim();
        const studentId = String(body.studentId || '').trim();
        const classLevel = String(body.classLevel || '').trim() as ClassLevel;
        const room = sanitizeSegment(String(body.room || '').trim());
        const academicYear = sanitizeSegment(String(body.academicYear || getEffectiveAcademicYear(db.settings)).trim());
        const workTitle = String(body.workTitle || '').trim();
        const description = String(body.description || '').trim();
        const members = String(body.members || '').trim();

        const validClasses: ClassLevel[] = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
        if (!studentName || !studentId || !validClasses.includes(classLevel) || !room || !academicYear || !workTitle || !description) {
          return { status: 400, body: { error: 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน' } };
        }

        let resolvedVideoSize = 0;
        let chunkMeta: { totalChunks: number; fileSize: number; fileName: string } | null = null;
        const rawDriveFileId = String(body.uploadedDriveFileId || '').trim();
        const uploadedDriveFileId = /^[A-Za-z0-9_-]{10,128}$/.test(rawDriveFileId) ? rawDriveFileId : '';
        const videoBase64 = typeof body.videoBase64 === 'string' ? body.videoBase64.trim() : '';
        let inlineVideoBuffer: Buffer | null = null;

        if (uploadedDriveFileId) {
          const declaredSize = Number(body.fileSize || 0);
          resolvedVideoSize = Number.isFinite(declaredSize) && declaredSize > 0 ? declaredSize : 1;
        } else if (chunkSessionDir) {
          const metaPath = path.join(chunkSessionDir, 'meta.json');
          if (!fs.existsSync(metaPath)) {
            return { status: 400, body: { error: 'ไม่พบข้อมูลไฟล์วิดีโอที่อัปโหลด' } };
          }
          chunkMeta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
          for (let i = 0; i < chunkMeta!.totalChunks; i++) {
            const cp = path.join(chunkSessionDir, `chunk_${String(i).padStart(5, '0')}.part`);
            if (!fs.existsSync(cp)) {
              return { status: 400, body: { error: `ข้อมูลวิดีโอขาดหาย (ส่วนที่ ${i + 1}) กรุณาส่งใหม่อีกครั้ง` } };
            }
            resolvedVideoSize += fs.statSync(cp).size;
          }
          if (resolvedVideoSize !== chunkMeta!.fileSize) {
            return { status: 400, body: { error: 'ขนาดไฟล์วิดีโอที่ประกอบได้ไม่ครบถ้วน กรุณาส่งใหม่อีกครั้ง' } };
          }
        } else if (videoBase64) {
          const videoEnc = body.videoEncoding === 'base64url' ? 'base64url' : 'base64';
          inlineVideoBuffer = Buffer.from(videoBase64, videoEnc);
          resolvedVideoSize = inlineVideoBuffer.length;
        } else if (videoFile) {
          const isMp4 =
            videoFile.mimetype === 'video/mp4' ||
            videoFile.originalname.toLowerCase().endsWith('.mp4');
          if (!isMp4) {
            return { status: 400, body: { error: 'รองรับเฉพาะไฟล์วิดีโอสกุล .MP4 เท่านั้น' } };
          }
          resolvedVideoSize = videoFile.size;
        } else {
          return {
            status: 404,
            body: { error: 'ไม่พบเซสชันอัปโหลด กรุณาลองส่งใหม่อีกครั้ง' },
          };
        }

        const maxBytes = db.settings.maxFileSizeMB * 1024 * 1024;
        if (resolvedVideoSize <= 0 || resolvedVideoSize > maxBytes) {
          return {
            status: 400,
            body: { error: `ขนาดไฟล์วิดีโอเกินกำหนดสูงสุด (${db.settings.maxFileSizeMB} MB)` },
          };
        }

        const thumbBase64 = typeof body.thumbBase64 === 'string' ? body.thumbBase64.trim() : '';
        const thumbMime = typeof body.thumbMime === 'string' ? body.thumbMime.trim() : '';

        if (thumbFile) {
          const validThumb = ['image/jpeg', 'image/png', 'image/webp'].includes(thumbFile.mimetype);
          if (!validThumb) {
            return { status: 400, body: { error: 'ภาพหน้าปกต้องเป็นไฟล์ JPG, PNG หรือ WebP เท่านั้น' } };
          }
        } else if (thumbBase64) {
          const validThumb = ['image/jpeg', 'image/png', 'image/webp'].includes(thumbMime);
          if (!validThumb) {
            return { status: 400, body: { error: 'ภาพหน้าปกต้องเป็นไฟล์ JPG, PNG หรือ WebP เท่านั้น' } };
          }
        }

        if (db.settings.requireStudentVerification) {
          const studentRecord = db.students.find(
            (s) => s.studentId === studentId && s.academicYear === academicYear
          );
          if (studentRecord) {
            if (studentRecord.activeStatus !== 'Active') {
              return {
                status: 403,
                body: { error: 'รหัสนักเรียนนี้ถูกระงับสิทธิ์การส่งผลงานชั่วคราว' },
              };
            }
          } else if (!(/^\d{5}$/.test(studentId) && Number(studentId) >= 10000 && Number(studentId) <= 50000)) {
            return {
              status: 403,
              body: {
                error: `รหัสนักเรียน ${studentId} ไม่มีสิทธิ์ (กรุณากรอกรหัส 5 หลัก ตั้งแต่ 10000–50000 หรือรหัสที่มีในรายชื่อปีการศึกษา ${academicYear})`,
              },
            };
          }
        }

        const sameTitleDup = db.works.some(
          (w) =>
            w.studentId === studentId &&
            w.academicYear === academicYear &&
            w.workTitle.trim().toLowerCase() === workTitle.toLowerCase()
        );
        if (sameTitleDup) {
          return {
            status: 409,
            body: { error: 'คุณได้ส่งผลงานชื่อนี้ในปีการศึกษานี้ไปแล้ว' },
          };
        }

        if (!db.settings.allowMultipleWorksPerYear) {
          const alreadySubmitted = db.works.some(
            (w) => w.studentId === studentId && w.academicYear === academicYear && w.status !== 'Rejected'
          );
          if (alreadySubmitted) {
            return {
              status: 409,
              body: { error: `รหัสนักเรียน ${studentId} ได้ส่งผลงานในปีการศึกษา ${academicYear} แล้ว` },
            };
          }
        }

        const yearWorksCount = db.works.filter((w) => w.academicYear === academicYear).length + 1;
        let seq = yearWorksCount;
        let workId = `VID-${academicYear}-${String(seq).padStart(4, '0')}`;
        while (db.works.some((w) => w.workId === workId)) {
          seq += 1;
          workId = `VID-${academicYear}-${String(seq).padStart(4, '0')}`;
        }

        const folderRel = buildSafeDriveFolderPath(academicYear, room);
        const videosDir = path.resolve(UPLOADS_DIR, folderRel, 'Videos');
        const thumbsDir = path.resolve(UPLOADS_DIR, folderRel, 'Thumbnails');
        if (!videosDir.startsWith(UPLOADS_DIR + path.sep) || !thumbsDir.startsWith(UPLOADS_DIR + path.sep)) {
          return { status: 400, body: { error: 'ชื่อห้องเรียนหรือปีการศึกษาไม่ถูกต้อง' } };
        }
        ensureDir(videosDir);
        ensureDir(thumbsDir);

        const videoFileName = `${workId}.mp4`;
        const finalVideoPath = path.join(videosDir, videoFileName);
        let videoUrl = `/uploads/${folderRel}/Videos/${videoFileName}`;
        if (uploadedDriveFileId) {
          videoUrl = `https://drive.google.com/file/d/${uploadedDriveFileId}/preview`;
        } else if (chunkSessionDir && chunkMeta) {
          const fd = fs.openSync(finalVideoPath, 'w');
          try {
            for (let i = 0; i < chunkMeta.totalChunks; i++) {
              const cp = path.join(chunkSessionDir, `chunk_${String(i).padStart(5, '0')}.part`);
              const buf = fs.readFileSync(cp);
              fs.writeSync(fd, buf);
            }
          } finally {
            fs.closeSync(fd);
          }
          fs.rmSync(chunkSessionDir, { recursive: true, force: true });
          chunkSessionDir = null;
        } else if (inlineVideoBuffer) {
          fs.writeFileSync(finalVideoPath, inlineVideoBuffer);
        } else if (videoFile) {
          fs.renameSync(videoFile.path, finalVideoPath);
        }

        let thumbnailUrl = '/src/assets/images/thumb_sci_fi_alley_1795749966079.jpg';
        if (thumbFile) {
          const ext = path.extname(thumbFile.originalname).toLowerCase() || '.jpg';
          const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
          const thumbFileName = `${workId}${safeExt}`;
          const finalThumbPath = path.join(thumbsDir, thumbFileName);
          fs.renameSync(thumbFile.path, finalThumbPath);
          thumbnailUrl = `/uploads/${folderRel}/Thumbnails/${thumbFileName}`;
        } else if (thumbSessionDir) {
          const tMetaPath = path.join(thumbSessionDir, 'meta.json');
          if (fs.existsSync(tMetaPath)) {
            const tMeta = JSON.parse(fs.readFileSync(tMetaPath, 'utf-8')) as { totalChunks: number; fileName: string };
            const ext = path.extname(tMeta.fileName || '').toLowerCase();
            const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
            const thumbFileName = `${workId}${safeExt}`;
            const finalThumbPath = path.join(thumbsDir, thumbFileName);
            const tfd = fs.openSync(finalThumbPath, 'w');
            try {
              for (let i = 0; i < tMeta.totalChunks; i++) {
                const cp = path.join(thumbSessionDir, `chunk_${String(i).padStart(5, '0')}.part`);
                if (fs.existsSync(cp)) {
                  fs.writeSync(tfd, fs.readFileSync(cp));
                }
              }
            } finally {
              fs.closeSync(tfd);
            }
            fs.rmSync(thumbSessionDir, { recursive: true, force: true });
            thumbSessionDir = null;
            thumbnailUrl = `/uploads/${folderRel}/Thumbnails/${thumbFileName}`;
          }
        } else if (thumbBase64) {
          const safeExt =
            thumbMime === 'image/png' ? '.png' : thumbMime === 'image/webp' ? '.webp' : '.jpg';
          const thumbFileName = `${workId}${safeExt}`;
          const finalThumbPath = path.join(thumbsDir, thumbFileName);
          const thumbEnc = body.thumbEncoding === 'base64url' ? 'base64url' : 'base64';
          fs.writeFileSync(finalThumbPath, Buffer.from(thumbBase64, thumbEnc));
          thumbnailUrl = `/uploads/${folderRel}/Thumbnails/${thumbFileName}`;
        }

        const newWork: WorkRecord = {
          workId,
          studentId,
          studentName,
          classLevel,
          room,
          academicYear,
          workTitle,
          description,
          members: members || studentName,
          videoUrl,
          thumbnailUrl,
          voteCount: 0,
          status: 'Pending',
          submitDate: new Date().toISOString(),
          driveFolderPath: folderRel,
          fileSizeBytes: resolvedVideoSize,
        };

        db.works.push(newWork);
        writeDb(db);

        return {
          status: 201,
          createdWork: newWork,
          uploadedDriveFileId,
          snapshotSettings: { ...db.settings },
          body: {
            message: 'ส่งผลงานสำเร็จ! รอผู้ดูแลระบบตรวจสอบและอนุมัติเพื่อแสดงในคลังผลงาน',
            work: toPublicWork(newWork),
          },
        };
      });

      if (result.status >= 400) {
        cleanupTemp();
      } else if ('createdWork' in result && result.createdWork && result.snapshotSettings?.gasWebAppUrl) {
        await runBackgroundOrAwait(
          () => syncSingleWorkToGas(result.createdWork!, result.snapshotSettings!, result.uploadedDriveFileId),
          'Background GAS work sync failed'
        );
      }
      return { status: result.status, body: result.body };
    } catch (err) {
      cleanupTemp();
      console.error('Submit work error:', err);
      return { status: 500, body: { error: 'เกิดข้อผิดพลาดระหว่างบันทึกผลงาน กรุณาลองใหม่อีกครั้ง' } };
    }
  };

  const handleSubmitSave = async (req: Request, res: Response) => {
    const files = req.files as { video?: Express.Multer.File[]; thumbnail?: Express.Multer.File[] } | undefined;
    const videoFile = files?.video?.[0];
    const thumbFile = files?.thumbnail?.[0];
    const result = await finalizeWorkSubmission(extractPayload(req), videoFile, thumbFile);
    res.status(result.status).json(result.body);
  };

  // Public Gallery with multi-condition filters & pagination (also supports ?op=s|p|f upload fallback)
  app.get('/api/works', (req, res, next) => {
    const op = String(req.query.op || '');
    if (op === 's') {
      void handleSessionInit(req, res);
      return;
    }
    if (op === 'p') {
      handleChunkPart(req, res);
      return;
    }
    if (op === 'f') {
      void handleSubmitSave(req, res);
      return;
    }
    next();
  });

  app.get('/api/works', async (req, res) => {
    await pullStateFromGasIfNeeded();
    const db = readDb();
    const search = String(req.query.search || '').trim().toLowerCase();
    const classLevel = String(req.query.classLevel || '').trim();
    const room = String(req.query.room || '').trim();
    const academicYear = String(req.query.academicYear || '').trim();
    const sort = String(req.query.sort || 'latest');
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 9));

    let list = db.works.filter((w) => w.status === 'Approved');

    if (search) {
      list = list.filter(
        (w) =>
          w.workTitle.toLowerCase().includes(search) ||
          w.studentName.toLowerCase().includes(search) ||
          w.members.toLowerCase().includes(search) ||
          w.workId.toLowerCase().includes(search)
      );
    }
    if (classLevel && classLevel !== 'ALL') {
      list = list.filter((w) => w.classLevel === classLevel);
    }
    if (room && room !== 'ALL') {
      list = list.filter((w) => w.room.toLowerCase() === room.toLowerCase());
    }
    if (academicYear && academicYear !== 'ALL') {
      list = list.filter((w) => w.academicYear === academicYear);
    }

    if (sort === 'votes') {
      list.sort((a, b) => b.voteCount - a.voteCount || b.submitDate.localeCompare(a.submitDate));
    } else {
      list.sort((a, b) => b.submitDate.localeCompare(a.submitDate));
    }

    const total = list.length;
    const start = (page - 1) * limit;
    const items = list.slice(start, start + limit).map(toPublicWork);

    res.json({
      items,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      settings: toPublicSettings(db),
    });
  });

  // Public Hall of Fame (Yearly Top 10, All-Time Top 10, and Grade-Level Top 10 computed directly from VOTES)
  app.get('/api/hall-of-fame', async (req, res) => {
    await pullStateFromGasIfNeeded();
    const db = readDb();
    const pubSettings = toPublicSettings(db);
    const selectedYear = String(req.query.year || pubSettings.currentAcademicYear);
    const approved = db.works.filter((w) => w.status === 'Approved');

    const voteMap = new Map<string, number>();
    for (const v of db.votes) {
      if (v.voteStatus === 'Valid') {
        voteMap.set(v.workId, (voteMap.get(v.workId) || 0) + 1);
      }
    }

    const yearlyApproved = approved
      .filter((w) => w.academicYear === selectedYear)
      .map((w) => ({ ...toPublicWork(w), voteCount: voteMap.get(w.workId) || 0 }));
    const yearlyTotalVotes = yearlyApproved.reduce((sum, w) => sum + w.voteCount, 0);
    const yearlyTop10 = [...yearlyApproved]
      .sort((a, b) => b.voteCount - a.voteCount || a.submitDate.localeCompare(b.submitDate))
      .slice(0, 10);

    const allTimeApproved = approved.map((w) => {
      const total = voteMap.get(w.workId) || 0;
      return { ...toPublicWork(w), voteCount: total, totalAllTimeVotes: total };
    });
    const allTimeTotalVotes = allTimeApproved.reduce((sum, w) => sum + w.voteCount, 0);
    const allTimeTop10 = [...allTimeApproved]
      .sort((a, b) => b.totalAllTimeVotes - a.totalAllTimeVotes || a.submitDate.localeCompare(b.submitDate))
      .slice(0, 10);

    const classLevels: ClassLevel[] = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
    const byClassLevel = {} as Record<ClassLevel, { items: ReturnType<typeof toPublicWork>[]; totalVotes: number }>;
    for (const level of classLevels) {
      const levelWorks = approved
        .filter((w) => w.classLevel === level)
        .map((w) => ({ ...toPublicWork(w), voteCount: voteMap.get(w.workId) || 0 }));
      byClassLevel[level] = {
        items: [...levelWorks]
          .sort((a, b) => b.voteCount - a.voteCount || a.submitDate.localeCompare(b.submitDate))
          .slice(0, 10),
        totalVotes: levelWorks.reduce((sum, w) => sum + w.voteCount, 0),
      };
    }

    res.json({
      selectedYear,
      availableYears: pubSettings.availableYears,
      yearlyTop10,
      yearlyTotalVotes,
      allTimeTop10,
      allTimeTotalVotes,
      byClassLevel,
      lastUpdated: new Date().toISOString(),
    });
  });

  // Public settings
  app.get('/api/settings/public', (_req, res) => {
    const db = readDb();
    res.json(toPublicSettings(db));
  });

  // Upload endpoints
  app.post('/api/works/drive-session', async (req, res) => {
    try {
      const db = readDb();
      const body = extractPayload(req);
      const check = validateVideoUploadRequest(db, body);
      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }
      if (!db.settings.gasWebAppUrl || !isValidGasUrl(db.settings.gasWebAppUrl)) {
        res.json({
          enabled: false,
          serverless: IS_SERVERLESS,
          reasonCode: 'missing_gas_url',
          reason: 'ยังไม่ได้ตั้งค่า Google Apps Script Web App URL (GAS_WEB_APP_URL)',
        });
        return;
      }
      const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(
        db.settings.spreadsheetId,
        db.settings.driveFolderId
      );
      const tempWorkId = `VID-${check.academicYear}-TMP-${Date.now()}`;
      const resp = await callGasBridge(db.settings.gasWebAppUrl, {
        action: 'initDriveUpload',
        spreadsheetId: cleanSpreadsheetId,
        driveFolderId: db.settings.driveFolderId,
        academicYear: check.academicYear,
        room: check.room,
        workId: tempWorkId,
        fileSize: check.fileSize,
        origin: String(body.origin || req.headers.origin || ''),
      });
      const uploadUrl = String(resp.uploadUrl || '');
      if (!uploadUrl) {
        res.json({
          enabled: false,
          serverless: IS_SERVERLESS,
          reasonCode: 'gas_bridge_error',
          reason: 'Google Apps Script ไม่ได้ส่ง Upload URL กลับมา (โปรดอัปเดต Code.gs เวอร์ชันล่าสุด)',
        });
        return;
      }
      res.json({ enabled: true, uploadUrl, serverless: IS_SERVERLESS });
    } catch (err) {
      res.json({
        enabled: false,
        serverless: IS_SERVERLESS,
        reasonCode: 'gas_bridge_error',
        reason: err instanceof Error ? err.message : 'ไม่สามารถเปิดช่องทางอัปโหลด Google Drive ได้',
      });
    }
  });

  app.post(['/api/upload/init', '/api/works/session'], maybeFormFields, handleSessionInit);
  app.put(['/api/upload/init', '/api/works/session'], handleSessionInit);
  app.get(['/api/upload/init', '/api/works/session'], handleSessionInit);

  app.post(
    ['/api/upload/chunk', '/api/works/part'],
    express.raw({ type: 'application/octet-stream', limit: '4mb' }),
    maybeFormFields,
    handleChunkPart
  );
  app.put(['/api/upload/chunk', '/api/works/part'], handleChunkPart);
  app.get(['/api/upload/chunk', '/api/works/part'], handleChunkPart);

  app.post(
    ['/api/submit', '/api/works/save'],
    upload.fields([
      { name: 'video', maxCount: 1 },
      { name: 'thumbnail', maxCount: 1 },
    ]),
    handleSubmitSave
  );
  app.put(['/api/submit', '/api/works/save'], handleSubmitSave);
  app.get(['/api/submit', '/api/works/save'], handleSubmitSave);

  // Voting Endpoint (Strict Locking + 1 Vote Per Student Per Academic Year)
  app.post('/api/vote', async (req, res) => {
    const studentId = String(req.body?.studentId || '').trim();
    const workId = String(req.body?.workId || '').trim();

    if (!studentId || !workId) {
      res.status(400).json({ error: 'กรุณากรอกรหัสนักเรียนและเลือกผลงานที่ต้องการโหวต' });
      return;
    }

    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      if (!db.settings.voteOpen) {
        return { status: 403, body: { error: 'ระบบปิดรับการโหวตชั่วคราว' } };
      }

      const work = db.works.find((w) => w.workId === workId && w.status === 'Approved');
      if (!work) {
        return { status: 404, body: { error: 'ไม่พบผลงานหรือผลงานยังไม่ได้รับการอนุมัติ' } };
      }

      if (db.settings.requireStudentVerification) {
        const student = db.students.find(
          (s) => s.studentId === studentId && s.academicYear === work.academicYear
        );
        if (student) {
          if (student.activeStatus !== 'Active') {
            return {
              status: 403,
              body: { error: 'รหัสนักเรียนนี้ไม่มีสิทธิ์โหวตในขณะนี้' },
            };
          }
        } else if (!(/^\d{5}$/.test(studentId) && Number(studentId) >= 10000 && Number(studentId) <= 50000)) {
          return {
            status: 403,
            body: {
              error: `รหัสนักเรียน ${studentId} ไม่มีสิทธิ์ (กรุณากรอกรหัส 5 หลัก ตั้งแต่ 10000–50000 หรือรหัสที่มีในรายชื่อปีการศึกษา ${work.academicYear})`,
            },
          };
        }
      }

      const existingVote = db.votes.find(
        (v) =>
          v.studentId === studentId &&
          v.academicYear === work.academicYear &&
          v.voteStatus === 'Valid'
      );

      if (existingVote) {
        return {
          status: 409,
          body: {
            error: `รหัสนักเรียน ${studentId} ได้ใช้สิทธิ์โหวตในปีการศึกษา ${work.academicYear} ไปแล้ว`,
            alreadyVoted: true,
          },
        };
      }

      const prefix = `VOTE-${work.academicYear}-`;
      let maxSeq = 0;
      for (const v of db.votes) {
        if (v.voteId.startsWith(prefix)) {
          const num = parseInt(v.voteId.slice(prefix.length), 10);
          if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
        }
      }
      const nextVoteSeq = maxSeq + 1;
      const voteId = `${prefix}${String(nextVoteSeq).padStart(4, '0')}`;
      const newVote: VoteRecord = {
        voteId,
        studentId,
        workId: work.workId,
        academicYear: work.academicYear,
        voteDate: new Date().toISOString(),
        voteStatus: 'Valid',
      };

      db.votes.push(newVote);
      reconcileVoteCounts(db);
      writeDb(db);

      const updatedWork = db.works.find((w) => w.workId === work.workId)!;
      return {
        status: 200,
        newVote,
        updatedVoteCount: updatedWork.voteCount,
        snapshotSettings: { ...db.settings },
        body: {
          message: `โหวตให้ "${work.workTitle}" สำเร็จ!`,
          workId: work.workId,
          voteCount: updatedWork.voteCount,
          academicYear: work.academicYear,
        },
      };
    });

    if (result.status === 200 && 'newVote' in result && result.newVote && result.snapshotSettings?.gasWebAppUrl) {
      await runBackgroundOrAwait(
        () => syncVoteToGas(result.newVote!, result.updatedVoteCount || 1, result.snapshotSettings!),
        'Background GAS vote sync failed'
      );
    }

    res.status(result.status).json(result.body);
  });

  // Admin Authentication Status / Setup / Login
  app.get('/api/admin/auth-status', (req, res) => {
    const db = readDb();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : undefined;

    res.json({
      configuredByEnv: envPasscode.length > 0,
      hasClaimedPassword: Boolean(db.adminCredential),
      authenticated: verifyAdminToken(token),
    });
  });

  app.post('/api/admin/setup', async (req, res) => {
    const password = String(req.body?.password || '').trim();
    if (password.length < 6) {
      res.status(400).json({ error: 'รหัสผ่านผู้ดูแลระบบต้องมีอย่างน้อย 6 ตัวอักษร' });
      return;
    }

    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      if (envPasscode.length > 0 || db.adminCredential) {
        return { status: 403, body: { error: 'บัญชีผู้ดูแลระบบถูกตั้งค่าไว้แล้ว กรุณาเข้าสู่ระบบ' } };
      }

      db.adminCredential = hashPassword(password);
      writeDb(db);
      return { status: 200, body: { token: issueAdminToken() } };
    });

    res.status(result.status).json(result.body);
  });

  app.post('/api/admin/login', (req, res) => {
    const password = String(req.body?.password || '').trim();
    if (!password) {
      res.status(400).json({ error: 'กรุณากรอกรหัสผ่านผู้ดูแลระบบ' });
      return;
    }

    const db = readDb();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();

    if (envPasscode.length > 0) {
      if (!verifyEnvPasscode(password, envPasscode)) {
        res.status(401).json({ error: 'รหัสผ่านไม่ถูกต้อง' });
        return;
      }
      res.json({ token: issueAdminToken() });
      return;
    }

    if (!db.adminCredential) {
      res.status(400).json({ error: 'ยังไม่ได้ตั้งค่ารหัสผ่านผู้ดูแลระบบ กรุณาตั้งค่ารหัสผ่านครั้งแรก' });
      return;
    }

    if (!verifyPassword(password, db.adminCredential)) {
      res.status(401).json({ error: 'รหัสผ่านไม่ถูกต้อง' });
      return;
    }

    res.json({ token: issueAdminToken() });
  });

  // Protected Admin Routes
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    await pullStateFromGasIfNeeded(true);
    const db = readDb();
    const pubSettings = toPublicSettings(db);
    res.json({
      works: [...db.works].sort((a, b) => b.submitDate.localeCompare(a.submitDate)),
      students: [...db.students].sort((a, b) => a.studentId.localeCompare(b.studentId)),
      votes: [...db.votes].sort((a, b) => b.voteDate.localeCompare(a.voteDate)),
      settings: {
        ...pubSettings,
        driveFolderId: db.settings.driveFolderId,
        spreadsheetId: db.settings.spreadsheetId,
        gasWebAppUrl: db.settings.gasWebAppUrl || '',
        gasLastSyncAt: db.settings.gasLastSyncAt || '',
        gasLastSyncError: db.settings.gasLastSyncError || '',
      },
      stats: {
        totalWorks: db.works.length,
        pendingWorks: db.works.filter((w) => w.status === 'Pending').length,
        approvedWorks: db.works.filter((w) => w.status === 'Approved').length,
        rejectedWorks: db.works.filter((w) => w.status === 'Rejected').length,
        totalStudents: db.students.length,
        activeStudents: db.students.filter((s) => s.activeStatus === 'Active').length,
        uniqueCreators: new Set(db.works.map((w) => w.studentId)).size,
        totalVotes: db.votes.filter((v) => v.voteStatus === 'Valid').length,
        totalViews: typeof db.siteViews === 'number' && Number.isFinite(db.siteViews) ? db.siteViews : 0,
      },
      runtimeInfo: {
        isServerless: IS_SERVERLESS,
        hasEnvGasUrl: isValidGasUrl((process.env.GAS_WEB_APP_URL || '').trim()) || isValidGasUrl(FIXED_GAS_WEB_APP_URL),
      },
    });
  });

  const handleAdminWorkStatusUpdate = async (req: Request, res: Response) => {
    const workId = String(req.params.workId);
    const status = String(req.body?.status || '') as WorkStatus;
    if (!['Pending', 'Approved', 'Rejected'].includes(status)) {
      res.status(400).json({ error: 'สถานะผลงานไม่ถูกต้อง' });
      return;
    }

    let result = await dbLock.runExclusive(() => {
      const db = readDb();
      const work = db.works.find((w) => w.workId === workId);
      if (!work) return { status: 404 as const, body: { error: 'ไม่พบผลงาน' } };
      work.status = status;
      writeDb(db);
      return {
        status: 200 as const,
        updatedWork: { ...work },
        snapshotSettings: { ...db.settings },
        body: { work },
      };
    });

    if (result.status === 404 && IS_SERVERLESS) {
      await pullStateFromGasIfNeeded(true);
      result = await dbLock.runExclusive(() => {
        const db = readDb();
        const work = db.works.find((w) => w.workId === workId);
        if (!work) {
          const hasGas = Boolean(db.settings.gasWebAppUrl && isValidGasUrl(db.settings.gasWebAppUrl));
          return {
            status: 404 as const,
            body: {
              error: hasGas
                ? `ไม่พบผลงาน ${workId} ในระบบหรือ Google Sheets กรุณากดรีเฟรชหน้าเว็บ`
                : `ไม่พบผลงาน ${workId} บนเซิร์ฟเวอร์เครื่องนี้ (Vercel แยกหน่วยความจำชั่วคราวแต่ละเครื่อง) — กรุณารีเฟรชหน้าหรือตั้งค่า GAS_WEB_APP_URL ใน Vercel เพื่อเก็บข้อมูลถาวรผ่าน Google Sheets`,
            },
          };
        }
        work.status = status;
        writeDb(db);
        return {
          status: 200 as const,
          updatedWork: { ...work },
          snapshotSettings: { ...db.settings },
          body: { work },
        };
      });
    }

    if (
      result.status === 200 &&
      'updatedWork' in result &&
      result.updatedWork &&
      result.snapshotSettings?.gasWebAppUrl
    ) {
      lastGasPullAt = Date.now();
      const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(
        result.snapshotSettings.spreadsheetId,
        result.snapshotSettings.driveFolderId
      );
      await runBackgroundOrAwait(async () => {
        try {
          await callGasBridge(result.snapshotSettings!.gasWebAppUrl!, {
            action: 'updateWorkStatus',
            spreadsheetId: cleanSpreadsheetId,
            driveFolderId: result.snapshotSettings!.driveFolderId,
            workId,
            status,
          });
        } catch {
          await callGasBridge(result.snapshotSettings!.gasWebAppUrl!, {
            action: 'syncWork',
            spreadsheetId: cleanSpreadsheetId,
            driveFolderId: result.snapshotSettings!.driveFolderId,
            work: result.updatedWork,
          });
        }
      }, 'GAS status sync error');
    }

    res.status(result.status).json(result.body);
  };

  app.patch('/api/admin/works/:workId/status', requireAdmin, handleAdminWorkStatusUpdate);
  app.post('/api/admin/works/:workId/status', requireAdmin, handleAdminWorkStatusUpdate);

  const handleAdminWorkEdit = async (req: Request, res: Response) => {
    const workId = String(req.params.workId);
    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      const work = db.works.find((w) => w.workId === workId);
      if (!work) {
        return {
          status: 404,
          body: {
            error: IS_SERVERLESS
              ? `ไม่พบผลงาน ${workId} บนเซิร์ฟเวอร์เครื่องนี้ (กรุณารีเฟรชหน้าหรือตั้งค่า GAS_WEB_APP_URL บน Vercel)`
              : 'ไม่พบผลงาน',
          },
        };
      }

      const validClasses: ClassLevel[] = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
      if (req.body.workTitle) work.workTitle = String(req.body.workTitle).trim();
      if (req.body.description !== undefined) work.description = String(req.body.description).trim();
      if (req.body.studentName) work.studentName = String(req.body.studentName).trim();
      if (req.body.members !== undefined) work.members = String(req.body.members).trim();
      if (req.body.classLevel && validClasses.includes(req.body.classLevel)) work.classLevel = req.body.classLevel;
      if (req.body.room) work.room = sanitizeSegment(String(req.body.room));
      if (req.body.academicYear) work.academicYear = sanitizeSegment(String(req.body.academicYear));
      if (req.body.status && ['Pending', 'Approved', 'Rejected'].includes(req.body.status)) {
        work.status = req.body.status;
      }

      work.driveFolderPath = buildSafeDriveFolderPath(work.academicYear, work.room);
      writeDb(db);
      return { status: 200, updatedWork: { ...work }, snapshotSettings: { ...db.settings }, body: { work } };
    });

    if (result.status === 200 && 'updatedWork' in result && result.updatedWork && result.snapshotSettings?.gasWebAppUrl) {
      const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(
        result.snapshotSettings.spreadsheetId,
        result.snapshotSettings.driveFolderId
      );
      await runBackgroundOrAwait(async () => {
        await callGasBridge(result.snapshotSettings!.gasWebAppUrl!, {
          action: 'syncWork',
          spreadsheetId: cleanSpreadsheetId,
          driveFolderId: result.snapshotSettings!.driveFolderId,
          work: result.updatedWork,
        });
      }, 'GAS edit sync error');
    }

    res.status(result.status).json(result.body);
  };

  app.put('/api/admin/works/:workId', requireAdmin, handleAdminWorkEdit);
  app.post('/api/admin/works/:workId/edit', requireAdmin, handleAdminWorkEdit);

  const handleAdminWorkDelete = async (req: Request, res: Response) => {
    const workId = String(req.params.workId);
    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      const idx = db.works.findIndex((w) => w.workId === workId);
      if (idx === -1) {
        return {
          status: 404,
          body: {
            error: IS_SERVERLESS
              ? `ไม่พบผลงาน ${workId} บนเซิร์ฟเวอร์เครื่องนี้ (กรุณารีเฟรชหน้าหรือตั้งค่า GAS_WEB_APP_URL บน Vercel)`
              : 'ไม่พบผลงาน',
          },
        };
      }
      db.works.splice(idx, 1);
      db.votes = db.votes.filter((v) => v.workId !== workId);
      reconcileVoteCounts(db);
      writeDb(db);
      return { status: 200, snapshotSettings: { ...db.settings }, body: { deleted: workId } };
    });

    if (result.status === 200 && 'snapshotSettings' in result && result.snapshotSettings?.gasWebAppUrl) {
      const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(
        result.snapshotSettings.spreadsheetId,
        result.snapshotSettings.driveFolderId
      );
      await runBackgroundOrAwait(async () => {
        await callGasBridge(result.snapshotSettings!.gasWebAppUrl!, {
          action: 'deleteWork',
          spreadsheetId: cleanSpreadsheetId,
          driveFolderId: result.snapshotSettings!.driveFolderId,
          workId,
        });
      }, 'GAS delete sync error');
    }

    res.status(result.status).json(result.body);
  };

  app.delete('/api/admin/works/:workId', requireAdmin, handleAdminWorkDelete);
  app.post('/api/admin/works/:workId/delete', requireAdmin, handleAdminWorkDelete);

  app.delete('/api/admin/works', requireAdmin, async (_req, res) => {
    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      const deletedWorkIds = db.works.map((w) => w.workId);
      const clearedWorks = db.works.length;
      const clearedVotes = db.votes.length;
      db.works = [];
      db.votes = [];
      writeDb(db);
      return {
        status: 200,
        deletedWorkIds,
        snapshotSettings: { ...db.settings },
        body: { clearedWorks, clearedVotes },
      };
    });

    if (
      result.status === 200 &&
      result.snapshotSettings?.gasWebAppUrl &&
      result.deletedWorkIds.length > 0
    ) {
      const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(
        result.snapshotSettings.spreadsheetId,
        result.snapshotSettings.driveFolderId
      );
      await runBackgroundOrAwait(async () => {
        for (const workId of result.deletedWorkIds) {
          await callGasBridge(result.snapshotSettings!.gasWebAppUrl!, {
            action: 'deleteWork',
            spreadsheetId: cleanSpreadsheetId,
            driveFolderId: result.snapshotSettings!.driveFolderId,
            workId,
          });
        }
      }, 'GAS clear all works sync error');
    }

    res.status(result.status).json(result.body);
  });

  const handleAdminVoteStatusUpdate = async (req: Request, res: Response) => {
    const voteId = String(req.params.voteId || '').trim();
    const voteStatus = req.body?.voteStatus === 'Void' ? 'Void' : req.body?.voteStatus === 'Valid' ? 'Valid' : null;
    if (!voteStatus) {
      res.status(400).json({ error: 'สถานะผลโหวตต้องเป็น Valid หรือ Void เท่านั้น' });
      return;
    }

    const applyUpdate = () =>
      dbLock.runExclusive(() => {
        const db = readDb();
        const vote = db.votes.find((v) => v.voteId === voteId);
        if (!vote) {
          return {
            status: 404 as const,
            body: { error: `ไม่พบรายการโหวต ${voteId}` },
          };
        }
        vote.voteStatus = voteStatus;
        reconcileVoteCounts(db);
        writeDb(db);
        const updatedWork = db.works.find((w) => w.workId === vote.workId);
        return {
          status: 200 as const,
          updatedVote: { ...vote },
          updatedWorkCount: updatedWork ? updatedWork.voteCount : 0,
          snapshotSettings: { ...db.settings },
          body: { vote, voteCount: updatedWork ? updatedWork.voteCount : 0 },
        };
      });

    let result = await applyUpdate();
    if (result.status === 404 && IS_SERVERLESS) {
      await pullStateFromGasIfNeeded(true);
      result = await applyUpdate();
    }

    if (
      result.status === 200 &&
      'updatedVote' in result &&
      result.updatedVote &&
      result.snapshotSettings?.gasWebAppUrl
    ) {
      lastGasPullAt = Date.now();
      const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(
        result.snapshotSettings.spreadsheetId,
        result.snapshotSettings.driveFolderId
      );
      await runBackgroundOrAwait(async () => {
        try {
          await callGasBridge(result.snapshotSettings!.gasWebAppUrl!, {
            action: 'updateVoteStatus',
            spreadsheetId: cleanSpreadsheetId,
            driveFolderId: result.snapshotSettings!.driveFolderId,
            voteId: result.updatedVote.voteId,
            workId: result.updatedVote.workId,
            voteStatus: result.updatedVote.voteStatus,
            voteCount: result.updatedWorkCount,
          });
        } catch {
          await callGasBridge(result.snapshotSettings!.gasWebAppUrl!, {
            action: 'syncVote',
            spreadsheetId: cleanSpreadsheetId,
            driveFolderId: result.snapshotSettings!.driveFolderId,
            vote: result.updatedVote,
            voteCount: result.updatedWorkCount,
          });
        }
      }, 'GAS vote status sync error');
    }

    res.status(result.status).json(result.body);
  };

  app.patch('/api/admin/votes/:voteId/status', requireAdmin, handleAdminVoteStatusUpdate);
  app.post('/api/admin/votes/:voteId/status', requireAdmin, handleAdminVoteStatusUpdate);

  const handleAdminVoteDelete = async (req: Request, res: Response) => {
    const voteId = String(req.params.voteId || '').trim();
    const applyDelete = () =>
      dbLock.runExclusive(() => {
        const db = readDb();
        const idx = db.votes.findIndex((v) => v.voteId === voteId);
        if (idx === -1) {
          return {
            status: 404 as const,
            body: { error: `ไม่พบรายการโหวต ${voteId}` },
          };
        }
        const [removed] = db.votes.splice(idx, 1);
        reconcileVoteCounts(db);
        writeDb(db);
        const updatedWork = db.works.find((w) => w.workId === removed.workId);
        return {
          status: 200 as const,
          removedVote: removed,
          updatedWorkCount: updatedWork ? updatedWork.voteCount : 0,
          snapshotSettings: { ...db.settings },
          body: { deleted: voteId, workId: removed.workId, voteCount: updatedWork ? updatedWork.voteCount : 0 },
        };
      });

    let result = await applyDelete();
    if (result.status === 404 && IS_SERVERLESS) {
      await pullStateFromGasIfNeeded(true);
      result = await applyDelete();
    }

    if (
      result.status === 200 &&
      'removedVote' in result &&
      result.removedVote &&
      result.snapshotSettings?.gasWebAppUrl
    ) {
      lastGasPullAt = Date.now();
      const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(
        result.snapshotSettings.spreadsheetId,
        result.snapshotSettings.driveFolderId
      );
      await runBackgroundOrAwait(async () => {
        await callGasBridge(result.snapshotSettings!.gasWebAppUrl!, {
          action: 'deleteVote',
          spreadsheetId: cleanSpreadsheetId,
          driveFolderId: result.snapshotSettings!.driveFolderId,
          voteId: result.removedVote.voteId,
          workId: result.removedVote.workId,
          voteCount: result.updatedWorkCount,
        });
      }, 'GAS delete vote sync error');
    }

    res.status(result.status).json(result.body);
  };

  app.delete('/api/admin/votes/:voteId', requireAdmin, handleAdminVoteDelete);
  app.post('/api/admin/votes/:voteId/delete', requireAdmin, handleAdminVoteDelete);

  const handleAdminVotesClear = async (_req: Request, res: Response) => {
    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      const clearedVotes = db.votes.length;
      db.votes = [];
      reconcileVoteCounts(db);
      writeDb(db);
      return {
        status: 200 as const,
        snapshotSettings: { ...db.settings },
        body: { clearedVotes },
      };
    });

    if (result.status === 200 && result.snapshotSettings?.gasWebAppUrl) {
      lastGasPullAt = Date.now();
      const cleanSpreadsheetId = normalizeSpreadsheetIdForGas(
        result.snapshotSettings.spreadsheetId,
        result.snapshotSettings.driveFolderId
      );
      await runBackgroundOrAwait(async () => {
        await callGasBridge(result.snapshotSettings!.gasWebAppUrl!, {
          action: 'clearVotes',
          spreadsheetId: cleanSpreadsheetId,
          driveFolderId: result.snapshotSettings!.driveFolderId,
        });
      }, 'GAS clear votes sync error');
    }

    res.status(result.status).json(result.body);
  };

  app.delete('/api/admin/votes', requireAdmin, handleAdminVotesClear);
  app.post('/api/admin/votes/clear', requireAdmin, handleAdminVotesClear);

  app.post('/api/admin/students', requireAdmin, async (req, res) => {
    const studentId = String(req.body?.studentId || '').trim();
    const studentName = String(req.body?.studentName || '').trim();
    const classLevel = String(req.body?.classLevel || 'ม.1').trim() as ClassLevel;
    const room = sanitizeSegment(String(req.body?.room || 'M1.1').trim());
    const academicYear = sanitizeSegment(String(req.body?.academicYear || '2569').trim());
    const activeStatus = req.body?.activeStatus === 'Inactive' ? 'Inactive' : 'Active';

    if (!studentId || !studentName) {
      res.status(400).json({ error: 'กรุณากรอกรหัสนักเรียนและชื่อ-นามสกุล' });
      return;
    }

    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      const existing = db.students.find(
        (s) => s.studentId === studentId && s.academicYear === academicYear
      );
      if (existing) {
        existing.studentName = studentName;
        existing.classLevel = classLevel;
        existing.room = room;
        existing.activeStatus = activeStatus;
      } else {
        db.students.push({ studentId, studentName, classLevel, room, academicYear, activeStatus });
      }
      writeDb(db);
      return { status: 200, body: { students: db.students } };
    });

    res.status(result.status).json(result.body);
  });

  app.post('/api/admin/students/import', requireAdmin, async (req, res) => {
    const rows = Array.isArray(req.body?.students) ? req.body.students : [];
    if (rows.length === 0) {
      res.status(400).json({ error: 'ไม่พบข้อมูลนักเรียนสำหรับนำเข้า' });
      return;
    }

    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      let importedCount = 0;
      for (const row of rows) {
        const studentId = String(row.studentId || '').trim();
        const studentName = String(row.studentName || '').trim();
        const classLevel = (String(row.classLevel || 'ม.1').trim() || 'ม.1') as ClassLevel;
        const room = sanitizeSegment(String(row.room || 'M1.1').trim());
        const academicYear = sanitizeSegment(String(row.academicYear || db.settings.currentAcademicYear).trim());
        const activeStatus = row.activeStatus === 'Inactive' ? 'Inactive' : 'Active';
        if (!studentId || !studentName) continue;

        const existing = db.students.find(
          (s) => s.studentId === studentId && s.academicYear === academicYear
        );
        if (existing) {
          existing.studentName = studentName;
          existing.classLevel = classLevel;
          existing.room = room;
          existing.activeStatus = activeStatus;
        } else {
          db.students.push({ studentId, studentName, classLevel, room, academicYear, activeStatus });
        }
        importedCount += 1;
      }
      writeDb(db);
      return { status: 200, body: { importedCount, students: db.students } };
    });

    res.status(result.status).json(result.body);
  });

  app.delete('/api/admin/students/:studentId/:academicYear', requireAdmin, async (req, res) => {
    const studentId = String(req.params.studentId);
    const academicYear = String(req.params.academicYear);

    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      db.students = db.students.filter(
        (s) => !(s.studentId === studentId && s.academicYear === academicYear)
      );
      writeDb(db);
      return { status: 200, body: { students: db.students } };
    });

    res.status(result.status).json(result.body);
  });

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    const rawGasUrl = typeof req.body?.gasWebAppUrl === 'string' ? req.body.gasWebAppUrl.trim() : undefined;
    if (rawGasUrl !== undefined && rawGasUrl !== '' && !isValidGasUrl(rawGasUrl)) {
      res.status(400).json({
        error: 'URL ของ Google Apps Script ไม่ถูกต้อง ต้องขึ้นต้นด้วย https://script.google.com/macros/ และลงท้ายด้วย /exec',
      });
      return;
    }

    const result = await dbLock.runExclusive(() => {
      const db = readDb();
      const s = req.body || {};
      if (s.siteName) db.settings.siteName = String(s.siteName).trim();
      if (typeof s.autoAcademicYear === 'boolean') db.settings.autoAcademicYear = s.autoAcademicYear;
      if (s.currentAcademicYear) db.settings.currentAcademicYear = sanitizeSegment(String(s.currentAcademicYear));
      if (typeof s.driveFolderId === 'string') {
        const cleanDrive = s.driveFolderId.trim();
        if (cleanDrive && !isValidGoogleResourceId(cleanDrive)) {
          return {
            status: 400,
            body: { error: 'Google Drive Root Folder ID ไม่ถูกต้อง (กรุณาใช้ ID ที่ถูกต้องจาก Google Drive)' },
          };
        }
        db.settings.driveFolderId = cleanDrive || FIXED_DRIVE_FOLDER_ID;
      }
      if (s.spreadsheetId !== undefined) {
        const cleanSheet = String(s.spreadsheetId).trim();
        if (cleanSheet && !isValidGoogleResourceId(cleanSheet)) {
          return {
            status: 400,
            body: { error: 'Google Spreadsheet ID ไม่ถูกต้อง (กรุณาใช้ ID จาก URL ของ Google Sheets)' },
          };
        }
        db.settings.spreadsheetId = cleanSheet || FIXED_SPREADSHEET_ID;
      }
      if (rawGasUrl !== undefined) {
        db.settings.gasWebAppUrl = rawGasUrl || FIXED_GAS_WEB_APP_URL;
        db.settings.gasLastSyncError = '';
      }
      applySettingsDefaults(db.settings);
      db.settings.maxFileSizeMB = FIXED_MAX_FILE_SIZE_MB;
      if (typeof s.submitOpen === 'boolean') db.settings.submitOpen = s.submitOpen;
      if (typeof s.voteOpen === 'boolean') db.settings.voteOpen = s.voteOpen;
      if (typeof s.requireStudentVerification === 'boolean') {
        db.settings.requireStudentVerification = s.requireStudentVerification;
      }
      if (typeof s.allowMultipleWorksPerYear === 'boolean') {
        db.settings.allowMultipleWorksPerYear = s.allowMultipleWorksPerYear;
      }
      if (s.primaryColor && /^#[0-9a-fA-F]{6}$/.test(String(s.primaryColor))) {
        db.settings.primaryColor = String(s.primaryColor);
      }

      writeDb(db);
      return {
        status: 200,
        body: {
          ...toPublicSettings(db),
          driveFolderId: db.settings.driveFolderId,
          spreadsheetId: db.settings.spreadsheetId,
          gasWebAppUrl: db.settings.gasWebAppUrl || '',
          gasLastSyncAt: db.settings.gasLastSyncAt || '',
          gasLastSyncError: db.settings.gasLastSyncError || '',
        },
      };
    });

    res.status(result.status).json(result.body);
  });

  app.post('/api/admin/gas/test', requireAdmin, async (req, res) => {
    const db = readDb();
    const gasUrl = String(req.body?.gasWebAppUrl ?? db.settings.gasWebAppUrl ?? '').trim();
    const driveFolderId = String(req.body?.driveFolderId ?? db.settings.driveFolderId ?? '').trim();
    const spreadsheetId = normalizeSpreadsheetIdForGas(
      String(req.body?.spreadsheetId ?? db.settings.spreadsheetId ?? ''),
      driveFolderId
    );

    if (!gasUrl || !isValidGasUrl(gasUrl)) {
      res.status(400).json({
        error: 'กรุณากรอก Google Apps Script Web App URL (ขึ้นต้นด้วย https://script.google.com/macros/ ... /exec)',
      });
      return;
    }

    try {
      const resp = await callGasBridge(gasUrl, {
        action: 'ping',
        spreadsheetId,
        driveFolderId,
      });
      await dbLock.runExclusive(() => {
        const fresh = readDb();
        fresh.settings.gasWebAppUrl = gasUrl;
        if (resp.spreadsheetId) fresh.settings.spreadsheetId = String(resp.spreadsheetId);
        if (driveFolderId) fresh.settings.driveFolderId = driveFolderId;
        fresh.settings.gasLastSyncAt = new Date().toISOString();
        fresh.settings.gasLastSyncError = '';
        writeDb(fresh);
      });
      res.json(resp);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'เชื่อมต่อ Google Apps Script ไม่สำเร็จ';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/admin/gas/sync-all', requireAdmin, async (_req, res) => {
    const db = readDb();
    if (!db.settings.gasWebAppUrl || !isValidGasUrl(db.settings.gasWebAppUrl)) {
      res.status(400).json({ error: 'ยังไม่ได้ตั้งค่า Google Apps Script Web App URL (/exec)' });
      return;
    }

    const errors: string[] = [];
    let syncedWorks = 0;
    let syncedVotes = 0;

    for (const work of db.works) {
      try {
        await syncSingleWorkToGas(work, db.settings);
        syncedWorks += 1;
      } catch (err) {
        errors.push(`${work.workId}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    for (const vote of db.votes) {
      try {
        const w = db.works.find((item) => item.workId === vote.workId);
        await syncVoteToGas(vote, w?.voteCount || 1, db.settings);
        syncedVotes += 1;
      } catch (err) {
        errors.push(`${vote.voteId}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await dbLock.runExclusive(() => {
      const fresh = readDb();
      fresh.settings.gasLastSyncAt = new Date().toISOString();
      fresh.settings.gasLastSyncError = errors.length > 0 ? errors.slice(0, 3).join(' | ') : '';
      writeDb(fresh);
    });

    res.json({
      success: errors.length === 0,
      syncedWorks,
      syncedVotes,
      errors,
    });
  });

  // Google Apps Script Deliverables API (Allowlisted files only)
  app.get('/api/gas/files', (_req, res) => {
    const files = GAS_FILE_MANIFEST.map((entry) => {
      const target = path.resolve(GAS_DIR, entry.filename);
      let content = '';
      if (target.startsWith(GAS_DIR + path.sep) && fs.existsSync(target)) {
        content = fs.readFileSync(target, 'utf-8');
      }
      return {
        filename: entry.filename,
        description: entry.description,
        content,
      };
    });
    res.json({ files });
  });

  app.get('/api/gas/download-zip', async (_req, res) => {
    const zip = new JSZip();
    for (const entry of GAS_FILE_MANIFEST) {
      const target = path.resolve(GAS_DIR, entry.filename);
      if (target.startsWith(GAS_DIR + path.sep) && fs.existsSync(target)) {
        zip.file(entry.filename, fs.readFileSync(target, 'utf-8'));
      }
    }
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="student-video-showcase-gas.zip"');
    res.send(buffer);
  });

  // Explicit JSON 404 for unknown /api/* routes (prevents HTML SPA fallback)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'ไม่พบเส้นทาง API ที่ร้องขอ' });
  });

  // Always return JSON for /api/* errors
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดที่เซิร์ฟเวอร์';
    res.status(400).json({ error: message });
  });

  return {
    app,
    saveChunkBuffer,
    createUploadSession,
    finalizeWorkSubmission,
    tempUploadDir,
    ensureDir,
    generateStarterVideosIfNeeded,
  };
}

let cachedVercelApp: express.Express | null = null;

function getVercelApp(): express.Express {
  if (!cachedVercelApp) {
    cachedVercelApp = createShowcaseApp().app;
  }
  return cachedVercelApp;
}

export default function handler(req: Request, res: Response) {
  return getVercelApp()(req, res);
}
