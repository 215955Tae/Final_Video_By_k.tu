import express from 'express';
import http from 'http';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import { createShowcaseApp } from './api/index.ts';

dotenv.config();

const ROOT_DIR = process.cwd();
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const {
    app,
    saveChunkBuffer,
    createUploadSession,
    finalizeWorkSubmission,
    generateStarterVideosIfNeeded,
  } = createShowcaseApp();

  // Vite dev middleware vs static production serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 });

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', async (raw, isBinary) => {
      try {
        if (isBinary) {
          const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer);
          if (buf.length < 37) {
            ws.send(JSON.stringify({ type: 'error', status: 400, error: 'ข้อมูลชิ้นส่วนไฟล์ไม่ถูกต้อง' }));
            return;
          }
          const uploadId = buf.subarray(0, 32).toString('ascii');
          const chunkIndex = buf.readUInt32BE(32);
          const payload = buf.subarray(36);
          const r = saveChunkBuffer(uploadId, chunkIndex, payload);
          if (r.status >= 400) {
            ws.send(JSON.stringify({ type: 'error', status: r.status, ...r.body }));
          } else {
            ws.send(JSON.stringify({ type: 'part_ok', uploadId, chunkIndex }));
          }
          return;
        }

        const msg = JSON.parse(raw.toString('utf8')) as {
          type?: string;
          reqId?: string;
          payload?: Record<string, unknown>;
        };
        if (msg.type === 'init') {
          const r = createUploadSession(msg.payload || {});
          if (r.status >= 400) {
            ws.send(JSON.stringify({ type: 'error', reqId: msg.reqId, status: r.status, ...r.body }));
          } else {
            ws.send(JSON.stringify({ type: 'init_ok', reqId: msg.reqId, ...r.body }));
          }
        } else if (msg.type === 'save') {
          const r = await finalizeWorkSubmission(msg.payload || {});
          if (r.status >= 400) {
            ws.send(JSON.stringify({ type: 'error', reqId: msg.reqId, status: r.status, ...r.body }));
          } else {
            ws.send(JSON.stringify({ type: 'save_ok', reqId: msg.reqId, status: r.status, ...r.body }));
          }
        }
      } catch (err) {
        ws.send(
          JSON.stringify({
            type: 'error',
            status: 500,
            error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเชื่อมต่ออัปโหลด',
          })
        );
      }
    });
  });

  server.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    if (reqUrl.pathname === '/api/ws-upload') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
      return;
    }
    socket.destroy();
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Student Video Showcase server running at http://localhost:${PORT}`);
    void generateStarterVideosIfNeeded();
  });
}

startServer();
