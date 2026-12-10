import { randomBytes, timingSafeEqual } from 'node:crypto';

export const isLoopback = (host) => ['127.0.0.1', '::1', 'localhost'].includes(host);

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

const cookieToken = (req) => (req.headers.cookie || '').split(';').map((c) => c.trim().split('='))
  .find(([k]) => k === 'sb')?.[1];

export function createAuth({ required, token } = {}) {
  const t = token || randomBytes(16).toString('hex');
  return {
    token: t,
    required: Boolean(required),
    // 'ok' | 'login' (valid ?t=, set cookie) | 'deny'
    check(req) {
      if (!required) return 'ok';
      const q = new URL(req.url, 'http://x').searchParams.get('t');
      if (q !== null) return same(q, t) ? 'login' : 'deny';
      return same(cookieToken(req) ?? '', t) ? 'ok' : 'deny';
    },
    loginResponse(res) {
      res.writeHead(302, { location: '/', 'set-cookie': `sb=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000` });
      res.end();
    },
  };
}
