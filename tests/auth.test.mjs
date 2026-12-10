import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createAuth, isLoopback } from '../src/auth.mjs';
import { createServer } from '../src/server.mjs';

function req(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    request({ port, path, host: '127.0.0.1', headers }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject).end();
  });
}

async function withServer(auth, fn) {
  const srv = createServer({ demo: true, auth, config: { projects: {} } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try { await fn(srv.address().port); } finally { srv.close(); }
}

const TOKEN = 'a'.repeat(32);

test('isLoopback', () => {
  assert.ok(isLoopback('127.0.0.1') && isLoopback('::1') && isLoopback('localhost'));
  assert.ok(!isLoopback('0.0.0.0') && !isLoopback('100.64.0.1'));
});

test('generated token is 32 hex chars', () => {
  assert.match(createAuth({ required: true }).token, /^[0-9a-f]{32}$/);
});

test('loopback: no cookie needed', () => withServer(createAuth({ required: false }), async (port) => {
  assert.equal((await req(port, '/api/board')).status, 200);
}));

test('required: 401 without cookie, 302+cookie with ?t=, 200 with cookie', () => withServer(createAuth({ required: true, token: TOKEN }), async (port) => {
  assert.equal((await req(port, '/api/board')).status, 401);
  assert.equal((await req(port, '/')).status, 401);
  const login = await req(port, `/?t=${TOKEN}`);
  assert.equal(login.status, 302);
  assert.equal(login.headers.location, '/');
  const cookie = login.headers['set-cookie'][0];
  assert.match(cookie, new RegExp(`^sb=${TOKEN};`));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.equal((await req(port, '/api/board', { cookie: `sb=${TOKEN}` })).status, 200);
}));

test('required: wrong or odd-length token is refused without throwing', () => withServer(createAuth({ required: true, token: TOKEN }), async (port) => {
  assert.equal((await req(port, `/?t=${'b'.repeat(32)}`)).status, 401);
  assert.equal((await req(port, '/?t=short')).status, 401);
  assert.equal((await req(port, '/api/board', { cookie: 'sb=x' })).status, 401);
}));
