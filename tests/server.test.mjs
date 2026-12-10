import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createServer } from '../src/server.mjs';

function get(port, path) {
  return new Promise((resolve, reject) => {
    request({ port, path, host: '127.0.0.1' }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
    }).on('error', reject).end();
  });
}

async function withServer(fn) {
  const srv = createServer({ demo: true, config: { projects: {} } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try { await fn(srv.address().port); } finally { srv.close(); }
}

test('demo board has 11 rows in 4 sections', () => withServer(async (port) => {
  const r = await get(port, '/api/board');
  assert.equal(r.status, 200);
  const b = JSON.parse(r.body);
  assert.deepEqual(b.sections.map((s) => s.key), ['jetzt', 'kurz', 'laeuft', 'weg']);
  assert.deepEqual(b.counts, { jetzt: 4, kurz: 3, laeuft: 1, weg: 3 });
  assert.ok(b.sections.find((s) => s.key === 'weg').items.some((r) => r.warn && r.shortTitle === 'DNS-Umzug'));
}));

test('index served as html', () => withServer(async (port) => {
  const r = await get(port, '/');
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /text\/html/);
}));

test('path traversal is refused', () => withServer(async (port) => {
  assert.equal((await get(port, '/../package.json')).status, 404);
  assert.equal((await get(port, '/%2e%2e/package.json')).status, 404);
}));

function post(port, path, body, type = 'application/json') {
  return new Promise((resolve, reject) => {
    const r = request({ port, path, host: '127.0.0.1', method: 'POST', headers: { 'content-type': type } }, (res) => {
      let b = '';
      res.on('data', (d) => (b += d));
      res.on('end', () => resolve({ status: res.statusCode, body: b ? JSON.parse(b) : null }));
    });
    r.on('error', reject);
    r.end(body ? JSON.stringify(body) : '');
  });
}

test('demo actions: archive, undo, tidy, tag; non-JSON POST refused', () => withServer(async (port) => {
  assert.equal((await post(port, '/api/archive/d09', null, 'text/plain')).status, 415);
  const a = await post(port, '/api/archive/d09');
  assert.equal(a.status, 200);
  let b = JSON.parse((await get(port, '/api/board')).body);
  assert.equal(b.counts.weg, 2);
  assert.equal((await post(port, `/api/undo/${a.body.undoId}`)).body.ok, true);
  b = JSON.parse((await get(port, '/api/board')).body);
  assert.equal(b.counts.weg, 3);
  const t = await post(port, '/api/tidy');
  assert.deepEqual(t.body.skipped, ['d11']);
  assert.equal(JSON.parse((await get(port, '/api/board')).body).counts.weg, 1);
  await post(port, '/api/tag', { cwd: '/home/demo/repos/network-success-sim', project: 'Blorbix' });
  b = JSON.parse((await get(port, '/api/board')).body);
  assert.equal(b.sections.flatMap((s) => s.items).find((r) => r.id === 'd06').project, 'Blorbix');
  assert.equal((await post(port, '/api/archive/nope')).status, 404);
}));

test('demo archive search and resume', () => withServer(async (port) => {
  const r = JSON.parse((await get(port, '/api/archive?q=kippball')).body);
  assert.equal(r.items.length, 1);
  assert.match(r.items[0].title, /Kippball/);
  const all = JSON.parse((await get(port, '/api/archive')).body);
  assert.ok(all.items.length >= 5);
  assert.ok(!all.items.some((x) => x.id === 'd01'));
  const res = await post(port, `/api/resume/${r.items[0].id}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.started, false);
  assert.match(res.body.cmd, /claude --resume/);
  assert.equal((await post(port, '/api/resume/nope')).status, 404);
}));

test('loopback mode rejects foreign Host header (DNS rebinding)', () => withServer(async (port) => {
  const r = await new Promise((resolve, reject) => {
    request({ port, path: '/api/board', host: '127.0.0.1', headers: { host: `attacker.example:${port}` } }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); }).on('error', reject).end();
  });
  assert.equal(r, 403);
  const ok = await new Promise((resolve, reject) => {
    request({ port, path: '/api/board', host: '127.0.0.1', headers: { host: `localhost:${port}` } }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); }).on('error', reject).end();
  });
  assert.equal(ok, 200);
}));

test('a pending scan is not restarted while it runs', async () => {
  let calls = 0;
  let release;
  const realNow = Date.now;
  const srv = createServer({ deps: { scan: () => { calls++; return new Promise((r) => { release = r; }); } }, config: { projects: {} } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  try {
    const first = get(port, '/api/board');
    await new Promise((r) => setTimeout(r, 30));
    Date.now = () => realNow() + 60000;
    const second = get(port, '/api/board');
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(calls, 1);
    release({ sections: [], counts: {}, projects: [], notices: [] });
    await Promise.all([first, second]);
  } finally { Date.now = realNow; srv.close(); }
});
