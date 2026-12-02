import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, FileVideo, FolderTree, Image as ImageIcon, Upload } from 'lucide-react';
import { ClassLevel, PublicSettings, PublicWork } from '../types';

interface SubmitPageProps {
  settings: PublicSettings | null;
  onSuccessToast: (msg: string) => void;
  onErrorToast: (msg: string) => void;
  onSubmitted: () => void;
}

const CLASSES: ClassLevel[] = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];

export const SubmitPage: React.FC<SubmitPageProps> = ({
  settings,
  onSuccessToast,
  onErrorToast,
  onSubmitted,
}) => {
  const [studentName, setStudentName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [classLevel, setClassLevel] = useState<ClassLevel>('ม.3');
  const [room, setRoom] = useState('M3.1');
  const [academicYear, setAcademicYear] = useState(settings?.currentAcademicYear || '2569');

  useEffect(() => {
    if (settings?.currentAcademicYear) {
      setAcademicYear(settings.currentAcademicYear);
    }
  }, [settings?.currentAcademicYear]);
  const [workTitle, setWorkTitle] = useState('');
  const [description, setDescription] = useState('');
  const [members, setMembers] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreview, setThumbPreview] = useState<string>('');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStageText, setUploadStageText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [proxyBlocked, setProxyBlocked] = useState(false);
  const [submittedWork, setSubmittedWork] = useState<PublicWork | null>(null);

  const maxMB = settings?.maxFileSizeMB || 500;

  const handleVideoChange = (file: File | null) => {
    setErrorMsg('');
    if (!file) {
      setVideoFile(null);
      return;
    }
    const isMp4 = file.type === 'video/mp4' || file.name.toLowerCase().endsWith('.mp4');
    if (!isMp4) {
      setErrorMsg('รองรับเฉพาะไฟล์วิดีโอสกุล .MP4 เท่านั้น');
      setVideoFile(null);
      return;
    }
    if (file.size > maxMB * 1024 * 1024) {
      setErrorMsg(`ขนาดไฟล์วิดีโอ (${(file.size / 1024 / 1024).toFixed(1)} MB) เกินกำหนดสูงสุด ${maxMB} MB`);
      setVideoFile(null);
      return;
    }
    setVideoFile(file);
  };

  const handleThumbChange = (file: File | null) => {
    setErrorMsg('');
    if (!file) {
      setThumbFile(null);
      setThumbPreview('');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('ขนาดภาพหน้าปกต้องไม่เกิน 10 MB');
      setThumbFile(null);
      setThumbPreview('');
      return;
    }
    setThumbFile(file);
    const reader = new FileReader();
    reader.onload = () => setThumbPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  type UploadTransport =
    | 'post-json'
    | 'post-form'
    | 'post-text'
    | 'put-text'
    | 'get-hex'
    | 'get';

  const toBase64Url = (base64: string) =>
    base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const utf8ToBase64Url = (obj: unknown): string => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return toBase64Url(btoa(bin));
  };

  const blobToHex = async (blob: Blob): Promise<string> => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  };

  const blobToBase64Url = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(toBase64Url(idx >= 0 ? res.slice(idx + 1) : res));
      };
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์จากอุปกรณ์ได้'));
      reader.readAsDataURL(blob);
    });

  const compressThumbToBlob = async (
    file: File
  ): Promise<{ blob: Blob; fileName: string; mime: string }> => {
    const lower = file.name.toLowerCase();
    const ext = lower.endsWith('.png') ? '.png' : lower.endsWith('.webp') ? '.webp' : '.jpg';
    if (file.size <= 220 * 1024) {
      return { blob: file, fileName: `thumb${ext}`, mime: file.type || 'image/jpeg' };
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        const maxWidth = 1024;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ไม่สามารถประมวลผลภาพหน้าปกได้'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('ไม่สามารถบีบอัดภาพหน้าปกได้'));
              return;
            }
            resolve({ blob, fileName: 'thumb.jpg', mime: 'image/jpeg' });
          },
          'image/jpeg',
          0.8
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('ไม่สามารถโหลดภาพหน้าปกได้'));
      };
      img.src = objUrl;
    });
  };

  const parseResponseSafe = async (res: Response, stage: string) => {
    const text = await res.text();
    try {
      return { isJson: true, data: JSON.parse(text || '{}') as Record<string, unknown> };
    } catch {
      const titleMatch = text.match(/<title[^>]*>([^<]+)<\/title>/i);
      const plain = (titleMatch ? titleMatch[1] : text.replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100);
      return {
        isJson: false,
        data: {
          error:
            res.status === 403
              ? `คำขอถูกบล็อกโดยพร็อกซี (${stage} · HTTP 403${plain ? `: ${plain}` : ''})`
              : `เซิร์ฟเวอร์ตอบกลับผิดปกติ (${stage} · HTTP ${res.status}${plain ? `: ${plain}` : ''})`,
        } as Record<string, unknown>,
      };
    }
  };

  const toQueryRecord = (payload: Record<string, unknown>, op: string): string => {
    const params = new URLSearchParams();
    params.set('op', op);
    const map: Record<string, string> = {
      kind: 'k',
      studentName: 'sn',
      studentId: 'sid',
      classLevel: 'cl',
      room: 'rm',
      academicYear: 'yr',
      workTitle: 'wt',
      description: 'ds',
      members: 'mb',
      fileName: 'fn',
      fileSize: 'fs',
      chunkSizeBytes: 'cs',
      uploadedVideoId: 'vid',
      uploadedThumbId: 'tid',
    };
    for (const [k, shortKey] of Object.entries(map)) {
      const val = payload[k];
      if (val !== undefined && val !== null && String(val) !== '') {
        params.set(shortKey, String(val));
      }
    }
    return `/api/works?${params.toString()}`;
  };

  const sendPayload = (
    endpoint: string,
    transport: UploadTransport,
    payload: Record<string, unknown>,
    opCode = 's'
  ): Promise<Response> => {
    if (transport === 'get-hex') {
      return fetch(toQueryRecord(payload, opCode), {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
    }
    if (transport === 'get') {
      const encoded = utf8ToBase64Url(payload);
      return fetch(`${endpoint}?p=${encodeURIComponent(encoded)}`, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
    }
    if (transport === 'post-form') {
      const fd = new FormData();
      for (const [k, v] of Object.entries(payload)) {
        if (v !== undefined && v !== null) {
          fd.append(k, String(v));
        }
      }
      return fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        body: fd,
      });
    }
    return fetch(endpoint, {
      method: transport === 'put-text' ? 'PUT' : 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type':
          transport === 'post-json' ? 'application/json' : 'text/plain;charset=UTF-8',
      },
      body: JSON.stringify(payload),
    });
  };

  const uploadViaWebSocket = async (
    baseSessionPayload: Record<string, unknown>,
    video: File,
    thumb: File | null,
    extraMeta: { members: string }
  ): Promise<
    | { ok: true; work: PublicWork; message: string }
    | { ok: false; fallback: boolean; error: string }
  > => {
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProto}//${window.location.host}/api/ws-upload`;

    let ws: WebSocket;
    try {
      ws = await new Promise<WebSocket>((resolve, reject) => {
        const socket = new WebSocket(wsUrl);
        socket.binaryType = 'arraybuffer';
        const timer = setTimeout(() => {
          try {
            socket.close();
          } catch {
            // ignore
          }
          reject(new Error('WebSocket timeout'));
        }, 4000);
        socket.onopen = () => {
          clearTimeout(timer);
          resolve(socket);
        };
        socket.onerror = () => {
          clearTimeout(timer);
          reject(new Error('WebSocket connection error'));
        };
      });
    } catch (err) {
      return {
        ok: false,
        fallback: true,
        error: err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ WebSocket ได้',
      };
    }

    const pending = new Map<
      string,
      { resolve: (msg: Record<string, unknown>) => void; reject: (err: Error) => void }
    >();

    const cleanupSocket = (err?: Error) => {
      for (const p of pending.values()) {
        p.reject(err || new Error('การเชื่อมต่อ WebSocket ถูกปิด'));
      }
      pending.clear();
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch {
        // ignore
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        const key =
          typeof msg.reqId === 'string'
            ? msg.reqId
            : msg.type === 'part_ok'
            ? `part:${msg.uploadId}:${msg.chunkIndex}`
            : '';
        if (key && pending.has(key)) {
          const entry = pending.get(key)!;
          pending.delete(key);
          entry.resolve(msg);
          return;
        }
        if (msg.type === 'error' && pending.size > 0) {
          const firstKey = pending.keys().next().value;
          if (firstKey) {
            const entry = pending.get(firstKey)!;
            pending.delete(firstKey);
            entry.resolve(msg);
          }
        }
      } catch {
        // ignore malformed message
      }
    };

    ws.onclose = () => cleanupSocket();
    ws.onerror = () => cleanupSocket(new Error('การเชื่อมต่อ WebSocket ขัดข้อง'));

    const sendRpc = (type: string, payload: Record<string, unknown>) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const reqId = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        pending.set(reqId, { resolve, reject });
        ws.send(JSON.stringify({ type, reqId, payload }));
      });

    const sendBinaryChunk = (uploadId: string, chunkIndex: number, sliceBuf: ArrayBuffer) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const key = `part:${uploadId}:${chunkIndex}`;
        pending.set(key, { resolve, reject });
        const idBytes = new TextEncoder().encode(uploadId);
        const frame = new Uint8Array(36 + sliceBuf.byteLength);
        frame.set(idBytes, 0);
        new DataView(frame.buffer).setUint32(32, chunkIndex, false);
        frame.set(new Uint8Array(sliceBuf), 36);
        ws.send(frame.buffer);
      });

    try {
      const initMsg = await sendRpc('init', {
        ...baseSessionPayload,
        chunkSizeBytes: 512 * 1024,
      });
      if (initMsg.type === 'error') {
        const status = Number(initMsg.status || 400);
        cleanupSocket();
        return {
          ok: false,
          fallback: status >= 500,
          error: String(initMsg.error || 'ไม่สามารถเริ่มต้นอัปโหลดได้'),
        };
      }

      const uploadId = String(initMsg.uploadId || '');
      const chunkSize = Number(initMsg.chunkSizeBytes) || 512 * 1024;
      const totalChunks = Math.ceil(video.size / chunkSize);
      const totalMBText = (video.size / 1024 / 1024).toFixed(1);

      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        setUploadStageText(
          `กำลังอัปโหลดวิดีโอ (${totalMBText} MB) — ส่วนที่ ${chunkIndex + 1}/${totalChunks}`
        );
        const start = chunkIndex * chunkSize;
        const end = Math.min(video.size, start + chunkSize);
        const sliceBuf = await video.slice(start, end).arrayBuffer();
        const partMsg = await sendBinaryChunk(uploadId, chunkIndex, sliceBuf);
        if (partMsg.type === 'error') {
          cleanupSocket();
          return {
            ok: false,
            fallback: false,
            error: String(partMsg.error || 'การส่งข้อมูลไฟล์วิดีโอขัดข้อง'),
          };
        }
        setUploadProgress(Math.min(92, Math.round(((chunkIndex + 1) / totalChunks) * 92)));
      }

      setUploadStageText('กำลังบันทึกข้อมูลและประกอบไฟล์วิดีโอ...');
      let thumbBase64 = '';
      let thumbMime = '';
      if (thumb) {
        const compressed = await compressThumbToBlob(thumb);
        thumbBase64 = await blobToBase64Url(compressed.blob);
        thumbMime = compressed.mime;
      }

      const saveMsg = await sendRpc('save', {
        ...baseSessionPayload,
        members: extraMeta.members,
        uploadedVideoId: uploadId,
        thumbBase64,
        thumbMime,
        thumbEncoding: 'base64url',
      });
      cleanupSocket();

      if (saveMsg.type === 'error') {
        return {
          ok: false,
          fallback: false,
          error: String(saveMsg.error || 'ไม่สามารถบันทึกผลงานได้'),
        };
      }

      return {
        ok: true,
        work: saveMsg.work as PublicWork,
        message: String(saveMsg.message || 'ส่งผลงานสำเร็จ!'),
      };
    } catch (err) {
      cleanupSocket();
      return {
        ok: false,
        fallback: true,
        error: err instanceof Error ? err.message : 'การเชื่อมต่อ WebSocket ล้มเหลว',
      };
    }
  };

  const uploadChunkWithRetry = async (
    uploadId: string,
    chunkIndex: number,
    sliceBlob: Blob,
    transport: UploadTransport,
    label: string
  ): Promise<{ ok: true } | { ok: false; error: string; proxy403: boolean; status: number }> => {
    let lastErr = '';
    let lastStatus = 500;
    const encoded = transport === 'get-hex' ? await blobToHex(sliceBlob) : await blobToBase64Url(sliceBlob);

    for (let attempt = 0; attempt < 3; attempt++) {
      let chunkRes: Response;
      if (transport === 'get-hex') {
        chunkRes = await fetch(
          `/api/works?op=p&u=${encodeURIComponent(uploadId)}&i=${chunkIndex}&h=${encoded}`,
          {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
          }
        );
      } else if (transport === 'get') {
        chunkRes = await fetch(
          `/api/works/part?u=${encodeURIComponent(uploadId)}&i=${chunkIndex}&d=${encodeURIComponent(encoded)}&e=base64url`,
          {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
          }
        );
      } else {
        chunkRes = await sendPayload('/api/works/part', transport, {
          uploadId,
          chunkIndex,
          data: encoded,
          encoding: 'base64url',
        });
      }

      lastStatus = chunkRes.status;
      const parsed = await parseResponseSafe(chunkRes, label);
      if (chunkRes.ok) {
        return { ok: true };
      }
      const isProxy403 = !parsed.isJson && chunkRes.status === 403;
      lastErr = String(parsed.data.error || 'การส่งข้อมูลไฟล์วิดีโอขัดข้อง');
      if (
        chunkRes.status >= 400 &&
        chunkRes.status < 500 &&
        chunkRes.status !== 408 &&
        chunkRes.status !== 429
      ) {
        return { ok: false, error: lastErr, proxy403: isProxy403, status: lastStatus };
      }
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
    return { ok: false, error: lastErr, proxy403: false, status: lastStatus };
  };

  const uploadBlobChunks = async (
    uploadId: string,
    blob: Blob,
    chunkSize: number,
    transport: UploadTransport,
    onProgress: (completed: number, total: number) => void,
    forcedConcurrency?: number
  ): Promise<{ ok: true } | { ok: false; error: string; proxy403: boolean; status: number }> => {
    const totalChunks = Math.ceil(blob.size / chunkSize);
    const concurrency =
      forcedConcurrency ?? (transport === 'get' || transport === 'get-hex' ? 8 : 3);
    let nextIndex = 0;
    let completed = 0;
    const uploadState: { fatal: { error: string; proxy403: boolean; status: number } | null } = {
      fatal: null,
    };

    const worker = async () => {
      while (!uploadState.fatal) {
        const chunkIndex = nextIndex++;
        if (chunkIndex >= totalChunks) return;
        const start = chunkIndex * chunkSize;
        const end = Math.min(blob.size, start + chunkSize);
        const res = await uploadChunkWithRetry(
          uploadId,
          chunkIndex,
          blob.slice(start, end),
          transport,
          `ส่งไฟล์ส่วนที่ ${chunkIndex + 1}/${totalChunks}`
        );
        if (!res.ok) {
          uploadState.fatal = { error: res.error, proxy403: res.proxy403, status: res.status };
          return;
        }
        completed += 1;
        onProgress(completed, totalChunks);
      }
    };

    const workers = Array.from({ length: Math.min(concurrency, Math.max(1, totalChunks)) }, () =>
      worker()
    );
    await Promise.all(workers);

    if (uploadState.fatal) {
      return {
        ok: false,
        error: uploadState.fatal.error,
        proxy403: uploadState.fatal.proxy403,
        status: uploadState.fatal.status,
      };
    }
    return { ok: true };
  };

  const uploadViaDriveDirect = async (
    baseSessionPayload: Record<string, unknown>,
    video: File,
    thumb: File | null,
    extraMeta: { members: string }
  ): Promise<
    | { ok: true; work: PublicWork; message: string }
    | { ok: false; fallback: boolean; error: string; serverless?: boolean }
  > => {
    let driveSessionRes: Response;
    try {
      driveSessionRes = await fetch('/api/works/drive-session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...baseSessionPayload,
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        }),
      });
    } catch {
      return { ok: false, fallback: true, error: '' };
    }

    const parsedSession = await parseResponseSafe(driveSessionRes, 'เตรียมช่องทาง Google Drive');
    if (!driveSessionRes.ok) {
      return {
        ok: false,
        fallback: !parsedSession.isJson && driveSessionRes.status === 403,
        error: String(parsedSession.data.error || 'ไม่สามารถตรวจสอบข้อมูลผลงานได้'),
      };
    }

    const serverless = Boolean(parsedSession.data.serverless);
    const uploadUrl = String(parsedSession.data.uploadUrl || '');
    const reasonCode = String(parsedSession.data.reasonCode || '');
    const reason = String(parsedSession.data.reason || '');
    if (!parsedSession.data.enabled || !uploadUrl) {
      if (serverless) {
        const msg =
          reasonCode === 'missing_gas_url'
            ? 'ไม่สามารถอัปโหลดไฟล์ขนาดเกิน 2.5 MB บน Vercel ได้ เนื่องจากยังไม่ได้ตั้งค่าตัวแปรสภาพแวดล้อม GAS_WEB_APP_URL — กรุณาให้ผู้ดูแลระบบเพิ่ม GAS_WEB_APP_URL (ลิงก์ .../exec ของ Google Apps Script) ใน Vercel > Settings > Environment Variables แล้ว Deploy ใหม่ เพื่อให้ระบบอัปโหลดไฟล์ใหญ่ตรงเข้า Google Drive ได้สูงสุด 500 MB (หรือลดขนาดไฟล์ให้ไม่เกิน 2.5 MB)'
            : `ไม่สามารถเปิดช่องทางอัปโหลดตรงเข้า Google Drive บน Vercel ได้ (${reason || 'กรุณาตรวจสอบการตั้งค่า Google Apps Script'}) — โปรดตรวจสอบว่าได้อัปเดต Code.gs เวอร์ชันล่าสุดและ Deploy เป็น Web App แบบ Anyone แล้ว`;
        return { ok: false, fallback: false, error: msg, serverless };
      }
      return { ok: false, fallback: true, error: '', serverless };
    }

    const driveChunkSize = 4 * 1024 * 1024; // 4 MB (multiple of 256 KB required by Google Drive)
    let offset = 0;
    let driveFileId = '';
    const totalMBText = (video.size / 1024 / 1024).toFixed(1);

    try {
      while (offset < video.size) {
        const endOffset = Math.min(video.size, offset + driveChunkSize);
        const slice = video.slice(offset, endOffset);
        setUploadStageText(
          `กำลังอัปโหลดตรงเข้า Google Drive (${totalMBText} MB) — ${Math.round(
            (offset / video.size) * 100
          )}%`
        );

        const putRes = await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': 'video/mp4',
            'Content-Range': `bytes ${offset}-${endOffset - 1}/${video.size}`,
          },
          body: slice,
        });

        if (putRes.status === 308) {
          offset = endOffset;
          setUploadProgress(Math.min(90, Math.round((offset / video.size) * 90)));
          continue;
        }

        if (putRes.ok) {
          const driveData = (await putRes.json().catch(() => ({}))) as { id?: string };
          if (!driveData.id) {
            return {
              ok: false,
              fallback: !serverless,
              error: 'ไม่พบ File ID จาก Google Drive หลังอัปโหลด',
              serverless,
            };
          }
          driveFileId = driveData.id;
          setUploadProgress(92);
          break;
        }

        return {
          ok: false,
          fallback: !serverless,
          error: `อัปโหลดตรงเข้า Google Drive ไม่สำเร็จ (HTTP ${putRes.status}) — กรุณาตรวจสอบว่าได้คัดลอก Code.gs ล่าสุดและ Deploy เป็น Web App (New version) แล้ว`,
          serverless,
        };
      }
    } catch {
      return {
        ok: false,
        fallback: !serverless,
        error: serverless
          ? 'เบราว์เซอร์ไม่สามารถส่งไฟล์ตรงเข้า Google Drive ได้ (CORS/Network) — กรุณาตรวจสอบว่าได้อัปเดต Code.gs ล่าสุดที่มีการส่ง Origin และ Deploy เป็น Web App (New version) แบบ Anyone แล้ว'
          : '',
        serverless,
      };
    }

    if (!driveFileId) {
      return {
        ok: false,
        fallback: !serverless,
        error: serverless ? 'อัปโหลดเข้า Google Drive ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' : '',
        serverless,
      };
    }

    setUploadStageText('กำลังบันทึกข้อมูลผลงานเข้า Google Sheets...');
    let inlineThumbBase64 = '';
    let inlineThumbMime = '';
    if (thumb) {
      const compressed = await compressThumbToBlob(thumb);
      inlineThumbBase64 = await blobToBase64Url(compressed.blob);
      inlineThumbMime = compressed.mime;
    }

    const saveRes = await sendPayload('/api/works/save', 'post-json', {
      ...baseSessionPayload,
      members: extraMeta.members,
      uploadedDriveFileId: driveFileId,
      thumbBase64: inlineThumbBase64,
      thumbMime: inlineThumbMime,
      thumbEncoding: 'base64url',
    });
    const saveParsed = await parseResponseSafe(saveRes, 'บันทึกผลงาน');
    if (saveRes.ok) {
      return {
        ok: true,
        work: saveParsed.data.work as PublicWork,
        message: String(saveParsed.data.message || 'ส่งผลงานสำเร็จ!'),
      };
    }

    return {
      ok: false,
      fallback: false,
      error: String(saveParsed.data.error || 'ไม่สามารถบันทึกผลงานได้'),
      serverless,
    };
  };

  const uploadSingleRequestDirect = async (
    baseSessionPayload: Record<string, unknown>,
    video: File,
    thumb: File | null,
    extraMeta: { members: string }
  ): Promise<
    | { ok: true; work: PublicWork; message: string }
    | { ok: false; fallback: boolean; error: string }
  > => {
    setUploadStageText(`กำลังส่งผลงาน (${(video.size / 1024 / 1024).toFixed(1)} MB)...`);
    setUploadProgress(35);
    const compressedThumb = thumb ? await compressThumbToBlob(thumb) : null;

    const fd = new FormData();
    for (const [k, v] of Object.entries({ ...baseSessionPayload, members: extraMeta.members })) {
      if (v !== undefined && v !== null) fd.append(k, String(v));
    }
    fd.append('video', video, video.name);
    if (compressedThumb) {
      fd.append('thumbnail', compressedThumb.blob, compressedThumb.fileName);
    }

    try {
      const res = await fetch('/api/works/save', {
        method: 'POST',
        credentials: 'same-origin',
        body: fd,
      });
      const parsed = await parseResponseSafe(res, 'ส่งผลงาน');
      if (res.ok) {
        return {
          ok: true,
          work: parsed.data.work as PublicWork,
          message: String(parsed.data.message || 'ส่งผลงานสำเร็จ!'),
        };
      }
      if (parsed.isJson || res.status !== 403) {
        return {
          ok: false,
          fallback: false,
          error: String(parsed.data.error || 'ไม่สามารถส่งผลงานได้'),
        };
      }
    } catch {
      // fall through to JSON inline
    }

    // Fallback to single JSON payload if multipart was 403 blocked
    setUploadProgress(55);
    const videoBase64 = await blobToBase64Url(video);
    const thumbBase64 = compressedThumb ? await blobToBase64Url(compressedThumb.blob) : '';
    const jsonRes = await sendPayload('/api/works/save', 'post-json', {
      ...baseSessionPayload,
      members: extraMeta.members,
      videoBase64,
      videoEncoding: 'base64url',
      thumbBase64,
      thumbMime: compressedThumb?.mime || '',
      thumbEncoding: 'base64url',
    });
    const jsonParsed = await parseResponseSafe(jsonRes, 'ส่งผลงาน');
    if (jsonRes.ok) {
      return {
        ok: true,
        work: jsonParsed.data.work as PublicWork,
        message: String(jsonParsed.data.message || 'ส่งผลงานสำเร็จ!'),
      };
    }
    if (jsonParsed.isJson || jsonRes.status !== 403) {
      return {
        ok: false,
        fallback: false,
        error: String(jsonParsed.data.error || 'ไม่สามารถส่งผลงานได้'),
      };
    }
    return { ok: false, fallback: true, error: String(jsonParsed.data.error || '') };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    setErrorMsg('');
    setProxyBlocked(false);

    if (
      !studentName.trim() ||
      !studentId.trim() ||
      !room.trim() ||
      !academicYear.trim() ||
      !workTitle.trim() ||
      !description.trim()
    ) {
      setErrorMsg('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน');
      return;
    }
    if (!videoFile) {
      setErrorMsg('กรุณาเลือกไฟล์วิดีโอ .MP4');
      return;
    }

    setUploading(true);
    setUploadProgress(1);
    setUploadStageText(
      `กำลังตรวจสอบสิทธิ์และเตรียมอัปโหลด (${(videoFile.size / 1024 / 1024).toFixed(1)} MB)...`
    );

    try {
      const baseSessionPayload = {
        studentName: studentName.trim(),
        studentId: studentId.trim(),
        classLevel,
        room: room.trim(),
        academicYear: academicYear.trim(),
        workTitle: workTitle.trim(),
        description: description.trim(),
        fileName: videoFile.name,
        fileSize: videoFile.size,
      };

      let knownServerless = false;

      // Strategy 1: Direct Resumable Upload to Google Drive (works up to 500 MB even on Vercel serverless)
      if (videoFile.size > 2.5 * 1024 * 1024) {
        const driveResult = await uploadViaDriveDirect(baseSessionPayload, videoFile, thumbFile, {
          members: members.trim(),
        });
        if (driveResult.ok) {
          setUploadProgress(100);
          setSubmittedWork(driveResult.work);
          onSuccessToast(driveResult.message);
          onSubmitted();
          setStudentName('');
          setStudentId('');
          setWorkTitle('');
          setDescription('');
          setMembers('');
          setVideoFile(null);
          setThumbFile(null);
          setThumbPreview('');
          setUploading(false);
          return;
        }
        if (driveResult.serverless) {
          knownServerless = true;
        }
        if (!driveResult.fallback) {
          setErrorMsg(driveResult.error);
          onErrorToast(driveResult.error);
          setUploading(false);
          return;
        }
      }

      // Strategy 2: Single-request atomic upload for videos <= 2.5 MB (avoids multi-container session loss)
      if (videoFile.size <= 2.5 * 1024 * 1024) {
        const singleResult = await uploadSingleRequestDirect(baseSessionPayload, videoFile, thumbFile, {
          members: members.trim(),
        });
        if (singleResult.ok) {
          setUploadProgress(100);
          setSubmittedWork(singleResult.work);
          onSuccessToast(singleResult.message);
          onSubmitted();
          setStudentName('');
          setStudentId('');
          setWorkTitle('');
          setDescription('');
          setMembers('');
          setVideoFile(null);
          setThumbFile(null);
          setThumbPreview('');
          setUploading(false);
          return;
        }
        if (!singleResult.fallback) {
          setErrorMsg(singleResult.error);
          onErrorToast(singleResult.error);
          setUploading(false);
          return;
        }
      }

      const transports: UploadTransport[] = [
        'post-json',
        'post-form',
        'post-text',
        'put-text',
        'get-hex',
        'get',
      ];
      let chosenTransport: UploadTransport = 'post-json';
      let uploadId = '';
      let chunkSize = 256 * 1024;
      let lastFailure: { error: string; proxy403: boolean; status?: number } | null = null;
      let triedWebSocket = false;

      for (const transport of transports) {
        chosenTransport = transport;
        const maxAttemptsForTransport = 2;
        for (let sessionAttempt = 1; sessionAttempt <= maxAttemptsForTransport; sessionAttempt++) {
          const isGetTransport = transport === 'get-hex' || transport === 'get';
          const requestedChunkBytes =
            transport === 'get-hex'
              ? 2560
              : transport === 'get'
              ? 4096
              : knownServerless
              ? 1536 * 1024
              : 256 * 1024;
          const initPayload = { ...baseSessionPayload, chunkSizeBytes: requestedChunkBytes };

          const initRes = await sendPayload('/api/works/session', transport, initPayload, 's');
          const initParsed = await parseResponseSafe(initRes, 'เริ่มต้นอัปโหลด');
          if (!initRes.ok) {
            const isProxy403 = !initParsed.isJson && initRes.status === 403;
            lastFailure = {
              error: String(initParsed.data.error || 'ไม่สามารถเริ่มต้นอัปโหลดได้'),
              proxy403: isProxy403,
              status: initRes.status,
            };
            if (isProxy403) {
              if (!triedWebSocket) {
                triedWebSocket = true;
                setUploadStageText('กำลังสลับไปอัปโหลดผ่าน WebSocket...');
                const wsResult = await uploadViaWebSocket(baseSessionPayload, videoFile, thumbFile, {
                  members: members.trim(),
                });
                if (wsResult.ok) {
                  setUploadProgress(100);
                  setSubmittedWork(wsResult.work);
                  onSuccessToast(wsResult.message);
                  onSubmitted();
                  setStudentName('');
                  setStudentId('');
                  setWorkTitle('');
                  setDescription('');
                  setMembers('');
                  setVideoFile(null);
                  setThumbFile(null);
                  setThumbPreview('');
                  setUploading(false);
                  return;
                }
                if (!wsResult.fallback) {
                  setErrorMsg(wsResult.error);
                  onErrorToast(wsResult.error);
                  setUploading(false);
                  return;
                }
              }
              break;
            }
            break;
          }

          const isServerless = Boolean(initParsed.data.serverless);
          if (isServerless) {
            knownServerless = true;
          }
          uploadId = String(initParsed.data.uploadId || '');
          chunkSize =
            Number(initParsed.data.chunkSizeBytes) ||
            (transport === 'get-hex' ? 2560 : transport === 'get' ? 4096 : 256 * 1024);

          const totalMBText = (videoFile.size / 1024 / 1024).toFixed(1);
          const chunkResult = await uploadBlobChunks(
            uploadId,
            videoFile,
            chunkSize,
            transport,
            (completed, total) => {
              setUploadStageText(`กำลังอัปโหลดวิดีโอ (${totalMBText} MB) — ส่วนที่ ${completed}/${total}`);
              setUploadProgress(Math.min(90, Math.round((completed / total) * 90)));
            },
            isServerless && !isGetTransport ? 1 : undefined
          );

          if (chunkResult.ok) {
            lastFailure = null;
            break;
          }

          lastFailure = {
            error: chunkResult.error,
            proxy403: chunkResult.proxy403,
            status: chunkResult.status,
          };

          // Retry once sequentially if a serverless container switched mid-upload (404 session lost)
          if (chunkResult.status === 404 && sessionAttempt < maxAttemptsForTransport) {
            setUploadStageText('กำลังเชื่อมเซสชันอัปโหลดใหม่...');
            continue;
          }
          break;
        }

        if (!lastFailure) {
          break;
        }
        if (!lastFailure.proxy403) {
          break;
        }
      }

      if (lastFailure) {
        if (lastFailure.proxy403) {
          let apiJsonReachable = false;
          let probeDetail = '';
          try {
            const probe = await fetch('/api/settings/public', {
              method: 'GET',
              credentials: 'same-origin',
              cache: 'no-store',
            });
            const ct = probe.headers.get('content-type') || '';
            const probeText = await probe.text();
            apiJsonReachable = probe.ok && ct.includes('application/json');
            if (!apiJsonReachable) {
              const titleMatch = probeText.match(/<title[^>]*>([^<]+)<\/title>/i);
              probeDetail = `HTTP ${probe.status}${titleMatch ? ` (${titleMatch[1]})` : ''}`;
            }
          } catch {
            apiJsonReachable = false;
          }
          setProxyBlocked(true);
          const msg = apiJsonReachable
            ? `${lastFailure.error} — พร็อกซีเครือข่ายปฏิเสธคำขออัปโหลดไฟล์ทั้งหมด ลองเปิดหน้าเว็บในแท็บใหม่หรือเปลี่ยนเครือข่าย`
            : `เบราว์เซอร์ยังไม่ผ่านการยืนยันสิทธิ์กับหน้าพรีวิว (${probeDetail || 'Cookie blocked'}) กรุณากด "เปิดหน้าเว็บในแท็บใหม่" หรือกดอนุญาตคุกกี้ของเว็บไซต์นี้`;
          setErrorMsg(msg);
          onErrorToast(msg);
        } else if (lastFailure.status === 404 && knownServerless) {
          const msg =
            'เซิร์ฟเวอร์ Vercel แยกการประมวลผลระหว่างชิ้นส่วนไฟล์ขนาดใหญ่ — กรุณาเชื่อมต่อ Google Apps Script Web App URL ในหน้าผู้ดูแลระบบเพื่ออัปโหลดตรงเข้า Google Drive (รองรับสูงสุด 500 MB) หรือใช้ไฟล์ขนาดไม่เกิน 2.5 MB';
          setErrorMsg(msg);
          onErrorToast(msg);
        } else {
          setErrorMsg(lastFailure.error);
          onErrorToast(lastFailure.error);
        }
        setUploading(false);
        return;
      }

      // Prepare thumbnail (chunked upload when using GET transports; inline base64url otherwise)
      setUploadStageText('กำลังบันทึกข้อมูลและประกอบไฟล์วิดีโอ...');
      const compressedThumb = thumbFile ? await compressThumbToBlob(thumbFile) : null;
      let inlineThumbBase64 = '';
      let inlineThumbMime = '';
      let uploadedThumbId = '';

      const finalizeTransports = transports.slice(transports.indexOf(chosenTransport));
      let finalRes!: Response;
      let finalParsed!: { isJson: boolean; data: Record<string, unknown> };

      for (const fTransport of finalizeTransports) {
        const isGetMode = fTransport === 'get' || fTransport === 'get-hex';
        if (compressedThumb) {
          if (isGetMode) {
            if (!uploadedThumbId) {
              const thumbChunkBytes = fTransport === 'get-hex' ? 2560 : 4096;
              const thumbInitRes = await sendPayload(
                '/api/works/session',
                fTransport,
                {
                  kind: 'thumb',
                  fileName: compressedThumb.fileName,
                  fileSize: compressedThumb.blob.size,
                  chunkSizeBytes: thumbChunkBytes,
                },
                's'
              );
              const thumbInitParsed = await parseResponseSafe(thumbInitRes, 'อัปโหลดภาพหน้าปก');
              if (!thumbInitRes.ok) {
                if (!thumbInitParsed.isJson && thumbInitRes.status === 403) {
                  setProxyBlocked(true);
                }
                const msg = String(thumbInitParsed.data.error || 'ไม่สามารถอัปโหลดภาพหน้าปกได้');
                setErrorMsg(msg);
                onErrorToast(msg);
                setUploading(false);
                return;
              }
              uploadedThumbId = String(thumbInitParsed.data.uploadId || '');
              const tChunkSize = Number(thumbInitParsed.data.chunkSizeBytes) || thumbChunkBytes;
              const tRes = await uploadBlobChunks(
                uploadedThumbId,
                compressedThumb.blob,
                tChunkSize,
                fTransport,
                () => setUploadProgress(94)
              );
              if (!tRes.ok) {
                if (tRes.proxy403) setProxyBlocked(true);
                setErrorMsg(tRes.error);
                onErrorToast(tRes.error);
                setUploading(false);
                return;
              }
            }
          } else if (!inlineThumbBase64) {
            inlineThumbBase64 = await blobToBase64Url(compressedThumb.blob);
            inlineThumbMime = compressedThumb.mime;
          }
        }

        finalRes = await sendPayload(
          '/api/works/save',
          fTransport,
          {
            studentName: studentName.trim(),
            studentId: studentId.trim(),
            classLevel,
            room: room.trim(),
            academicYear: academicYear.trim(),
            workTitle: workTitle.trim(),
            description: description.trim(),
            members: members.trim(),
            uploadedVideoId: uploadId,
            uploadedThumbId,
            thumbBase64: isGetMode ? '' : inlineThumbBase64,
            thumbMime: isGetMode ? '' : inlineThumbMime,
            thumbEncoding: 'base64url',
          },
          'f'
        );
        finalParsed = await parseResponseSafe(finalRes, 'บันทึกผลงาน');
        if (finalRes.ok || finalParsed.isJson || finalRes.status !== 403) {
          break;
        }
      }
      setUploadProgress(100);

      if (finalRes.ok) {
        setSubmittedWork(finalParsed.data.work as PublicWork);
        onSuccessToast(String(finalParsed.data.message || 'ส่งผลงานสำเร็จ!'));
        onSubmitted();
        setStudentName('');
        setStudentId('');
        setWorkTitle('');
        setDescription('');
        setMembers('');
        setVideoFile(null);
        setThumbFile(null);
        setThumbPreview('');
      } else {
        if (!finalParsed.isJson && finalRes.status === 403) {
          setProxyBlocked(true);
        }
        const msg =
          finalRes.status === 404 && knownServerless
            ? 'เซิร์ฟเวอร์ Vercel แยกการประมวลผลระหว่างคำขออัปโหลด — กรุณาตั้งค่า GAS_WEB_APP_URL ใน Vercel Environment Variables เพื่ออัปโหลดไฟล์ใหญ่ตรงเข้า Google Drive (สูงสุด 500 MB) หรือใช้ไฟล์ขนาดไม่เกิน 2.5 MB'
            : String(finalParsed.data.error || 'ไม่สามารถส่งผลงานได้');
        setErrorMsg(msg);
        onErrorToast(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'การเชื่อมต่ออัปโหลดล้มเหลว กรุณาลองใหม่อีกครั้ง';
      setErrorMsg(msg);
    } finally {
      setUploading(false);
    }
  };

  if (settings && !settings.submitOpen) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-14">
        <div className="bg-white dark:bg-[#0D1426] border border-amber-300 dark:border-amber-500/30 rounded-2xl p-8 text-center space-y-3 shadow-sm dark:shadow-none">
          <AlertCircle className="w-10 h-10 text-amber-500 dark:text-amber-400 mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">ระบบปิดรับการส่งผลงานชั่วคราว</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            ผู้ดูแลระบบได้ปิดการรับผลงานในขณะนี้ กรุณาติดต่อครูผู้รับผิดชอบกิจกรรม
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-8 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">ส่งผลงานวิดีโอนักเรียน</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          รองรับไฟล์วิดีโอ .MP4 ขนาดไม่เกิน <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-200">{maxMB} MB</span>{' '}
          ระบบจะสร้างรหัสผลงานอัตโนมัติและจัดเก็บไฟล์แยกตามปีการศึกษาและห้องเรียน
        </p>
      </div>

      {submittedWork && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-500/40 rounded-2xl p-6 space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-emerald-950 dark:text-white">ส่งผลงานสำเร็จแล้ว!</h2>
              <p className="text-sm text-emerald-800 dark:text-emerald-200">
                รหัสผลงานของคุณคือ{' '}
                <span className="font-mono-tabular font-semibold bg-emerald-200/70 dark:bg-emerald-500/20 text-emerald-950 dark:text-emerald-100 px-2 py-0.5 rounded">
                  {submittedWork.workId}
                </span>{' '}
                (สถานะปัจจุบัน: รอผู้ดูแลระบบอนุมัติ)
              </p>
              <p className="text-xs text-emerald-700 dark:text-slate-300">
                จัดเก็บที่: {submittedWork.driveFolderPath}
              </p>
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-white/10 rounded-2xl p-6 md:p-8 space-y-6 shadow-sm dark:shadow-none"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="sub-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              1. ชื่อ-นามสกุลผู้ส่ง *
            </label>
            <input
              id="sub-name"
              type="text"
              required
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="เช่น ธนกฤต วัฒนากูล"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="sub-sid" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              2. รหัสนักเรียน *
            </label>
            <input
              id="sub-sid"
              type="text"
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="กรอกรหัส 5 หลัก ตั้งแต่ 10000 – 50000"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
            />
            {settings?.requireStudentVerification && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                รองรับรหัสนักเรียน 5 หลัก ตั้งแต่ 10000 ถึง 50000 ทั้งหมด (และรายชื่อที่เพิ่มในหน้า Admin)
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div>
            <label htmlFor="sub-class" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              3. ระดับชั้น (ม.1–ม.6) *
            </label>
            <select
              id="sub-class"
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value as ClassLevel)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500"
            >
              {CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sub-room" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              4. ห้องเรียน *
            </label>
            <input
              id="sub-room"
              type="text"
              required
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              placeholder="เช่น M3.1, M6.2"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="sub-year" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              5. ปีการศึกษา *
            </label>
            <input
              id="sub-year"
              type="text"
              required
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              placeholder="เช่น 2569"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <FolderTree className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="font-mono-tabular truncate">
            โครงสร้างปลายทาง: Activities / 1. ผลงานปี {academicYear || '2569'} / 2. ห้องเรียน {room || 'M3.1'}
          </span>
        </div>

        <div>
          <label htmlFor="sub-title" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            6. ชื่อผลงาน *
          </label>
          <input
            id="sub-title"
            type="text"
            required
            value={workTitle}
            onChange={(e) => setWorkTitle(e.target.value)}
            placeholder="ระบุชื่อผลงานวิดีโอของคุณ"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label htmlFor="sub-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            7. คำอธิบายผลงาน *
          </label>
          <textarea
            id="sub-desc"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="เล่าเรื่องย่อ แนวคิด หรือแรงบันดาลใจในการสร้างสรรค์วิดีโอนี้"
            className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label htmlFor="sub-members" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            8. ชื่อสมาชิกในกลุ่ม (กรณีเป็นงานกลุ่ม)
          </label>
          <input
            id="sub-members"
            type="text"
            value={members}
            onChange={(e) => setMembers(e.target.value)}
            placeholder="ระบุชื่อสมาชิกเพิ่มเติม (คั่นด้วยเครื่องหมายจุลภาค)"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#070B16] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="sub-video" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              9. อัปโหลดไฟล์วิดีโอ (.MP4 สูงสุด {maxMB} MB) *
            </label>
            <label
              htmlFor="sub-video"
              className="flex flex-col items-center justify-center gap-2 min-h-[136px] p-4 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50 dark:bg-[#070B16] hover:border-blue-500/60 cursor-pointer transition-colors text-center"
            >
              <FileVideo className="w-7 h-7 text-blue-600 dark:text-blue-400" />
              {videoFile ? (
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-slate-900 dark:text-white break-all">{videoFile.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {(videoFile.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">คลิกเพื่อเลือกไฟล์ .MP4</p>
                  <p className="text-xs text-slate-500 dark:text-slate-500">ไม่เกิน {maxMB} MB</p>
                </div>
              )}
              <input
                id="sub-video"
                type="file"
                accept="video/mp4,.mp4"
                onChange={(e) => handleVideoChange(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label htmlFor="sub-thumb" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              10. ภาพหน้าปกผลงาน (ถ้ามี)
            </label>
            <label
              htmlFor="sub-thumb"
              className="flex flex-col items-center justify-center gap-2 min-h-[136px] p-4 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50 dark:bg-[#070B16] hover:border-blue-500/60 cursor-pointer transition-colors text-center overflow-hidden relative"
            >
              {thumbPreview ? (
                <img
                  src={thumbPreview}
                  alt="ตัวอย่างภาพหน้าปก"
                  className="w-full h-28 object-cover rounded-lg"
                />
              ) : (
                <>
                  <ImageIcon className="w-7 h-7 text-violet-600 dark:text-violet-400" />
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200">เลือกภาพหน้าปก (JPG / PNG)</p>
                    <p className="text-xs text-slate-500 dark:text-slate-500">แนะนำสัดส่วน 4:3 หรือ 16:9</p>
                  </div>
                </>
              )}
              <input
                id="sub-thumb"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleThumbChange(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {uploading && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-blue-600 dark:text-blue-300">
              <span>{uploadStageText || 'กำลังอัปโหลดไฟล์วิดีโอเข้าสู่ระบบ...'}</span>
              <span className="tabular-nums">{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-500/40 text-sm text-rose-800 dark:text-rose-200 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {proxyBlocked && (
              <div className="pl-6">
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-200"
                >
                  เปิดหน้าเว็บในแท็บใหม่เพื่อส่งผลงาน
                </a>
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={uploading}
          className="w-full min-h-[48px] px-6 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-60 flex items-center justify-center gap-2 transition-all"
        >
          <Upload className="w-4 h-4" />
          <span>{uploading ? `กำลังอัปโหลด (${uploadProgress}%)...` : 'ส่งผลงานเข้าประกวด'}</span>
        </button>
      </form>
    </div>
  );
};
