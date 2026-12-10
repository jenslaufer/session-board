import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demoBoard, demoArchiveIndex } from './demo.mjs';
import { createArchive, resume } from './archive.mjs';
import { createActions } from './actions.mjs';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const hostName = (h = '') => h.replace(/:\d+$/, '').toLowerCase();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

export const sendJson = (res, status, data) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
};

async function serveStatic(req, res) {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { path = '/'; }
  if (path === '/') path = '/index.html';
  const file = normalize(join(PUBLIC, path));
  if (!file.startsWith(PUBLIC) || path.includes('..')) return sendJson(res, 404, { error: 'not found' });
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    sendJson(res, 404, { error: 'not found' });
  }
}

async function readBody(req) {
  let b = '';
  for await (const chunk of req) { b += chunk; if (b.length > 1e5) throw new Error('body too large'); }
  return b ? JSON.parse(b) : {};
}

// deps.scan: () => Promise<Board>; deps.actions: from createActions; deps.routes: extra routes.
export function createServer({ demo = false, deps = {}, config = { projects: {} }, auth = null } = {}) {
  const actions = deps.actions || createActions({ config, exec: async () => ({ stdout: '' }), kill: () => {} });
  const archive = deps.archive || createArchive({ index: demoArchiveIndex() });
  const exec = deps.exec || (async () => ({ stdout: '' }));
  let memo = null;
  const board = async () => {
    if (demo) return demoBoard(actions.getState(), actions.getConfig().projects);
    // `at` is set when the scan settles, so a slow scan is never started twice.
    if (!memo || (memo.at && Date.now() - memo.at > 15000)) {
      const m = { at: 0, p: deps.scan() };
      m.p.then(() => { m.at = Date.now(); }, () => { if (memo === m) memo = null; });
      memo = m;
    }
    return memo.p;
  };
  const changed = () => { memo = null; };
  const rows = async () => (await board()).sections.flatMap((s) => s.items);
  const findRow = async (id) => (await rows()).find((r) => r.id === id);

  const routes = {
    'GET /api/board': async (req, res) => sendJson(res, 200, await board()),
    'POST /api/archive/:id': async (req, res, id) => {
      const row = await findRow(id);
      if (!row) return sendJson(res, 404, { error: 'unknown session' });
      const r = actions.archive(row); changed(); sendJson(res, 200, r);
    },
    'POST /api/tidy': async (req, res) => { const r = actions.tidy(await rows()); changed(); sendJson(res, 200, r); },
    'POST /api/undo/:id': async (req, res, id) => { const ok = actions.undo(id); changed(); sendJson(res, ok ? 200 : 404, { ok }); },
    'POST /api/tag': async (req, res) => {
      const { cwd, project } = await readBody(req);
      if (typeof cwd !== 'string' || typeof project !== 'string') return sendJson(res, 400, { error: 'cwd and project required' });
      actions.tag(cwd, project.trim().slice(0, 40)); changed(); sendJson(res, 200, { ok: true });
    },
    'GET /api/archive': async (req, res) => {
      const u = new URL(req.url, 'http://x');
      await archive.refresh();
      const liveIds = new Set((await rows()).filter((r) => r.live).map((r) => r.id));
      const cfg = actions.getConfig();
      const project = u.searchParams.get('project') || null;
      sendJson(res, 200, { items: archive.search({ q: u.searchParams.get('q') || '', project, config: cfg, liveIds }) });
    },
    'POST /api/resume/:id': async (req, res, id) => {
      const cfg = actions.getConfig();
      const row = archive.search({ config: cfg, limit: Infinity }).find((r) => r.id === id);
      if (!row) return sendJson(res, 404, { error: 'unknown session' });
      sendJson(res, 200, await resume(row, { config: demo ? { ...cfg, resumeCommand: null } : cfg, exec }));
    },
    ...(deps.routes || {}),
  };

  return http.createServer(async (req, res) => {
    // Without a token, only loopback Host names: blocks DNS-rebinding pages.
    if (!auth?.required && !LOOPBACK_HOSTS.has(hostName(req.headers.host))) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Forbidden host');
    }
    const access = auth ? auth.check(req) : 'ok';
    if (access === 'login') return auth.loginResponse(res);
    if (access === 'deny') {
      res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Bitte den Link mit Zugangscode öffnen (steht im Terminal, auch als QR-Code).');
    }
    const path = new URL(req.url, 'http://x').pathname;
    const [, , name, id] = path.split('/');
    const key = `${req.method} ${id ? `/api/${name}/:id` : path}`;
    try {
      if (req.method === 'POST' && !(req.headers['content-type'] || '').startsWith('application/json')) return sendJson(res, 415, { error: 'json only' });
      if (routes[key]) return await routes[key](req, res, id && decodeURIComponent(id));
      if (req.method === 'GET' && !path.startsWith('/api/')) return await serveStatic(req, res);
      sendJson(res, 404, { error: 'not found' });
    } catch (e) {
      sendJson(res, 500, { error: String(e.message || e) });
    }
  });
}
