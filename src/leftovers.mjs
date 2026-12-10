import { defaultExec } from './exec.mjs';

const TTL = 60000;
const cache = new Map();
export const clearCache = () => cache.clear();

function parseStatus(out) {
  let branch = null, ahead = 0, dirty = false;
  for (const line of out.split('\n')) {
    if (line.startsWith('# branch.head ')) branch = line.slice(14).trim();
    else if (line.startsWith('# branch.ab ')) ahead = Number(line.split(' ')[2]?.replace('+', '')) || 0;
    else if (line.trim() && !line.startsWith('#')) dirty = true;
  }
  return { branch: branch === '(detached)' ? null : branch, ahead, dirty };
}

async function fetchRepo(cwd, exec) {
  let status;
  try {
    status = parseStatus((await exec('git', ['-C', cwd, 'status', '--porcelain=v2', '--branch'])).stdout);
  } catch {
    return null;
  }
  let prs = [], ghOk = true;
  try {
    const { stdout } = await exec('gh', ['pr', 'list', '--author', '@me', '--state', 'open', '--json', 'number,title,url,headRefName'], { cwd });
    prs = JSON.parse(stdout);
  } catch (e) {
    ghOk = /no git remotes/i.test(`${e.stderr || ''}${e.message || ''}`);
  }
  return { ...status, prs, ghOk };
}

export async function repoLeftovers(cwd, { exec = defaultExec, now = Date.now() } = {}) {
  const hit = cache.get(cwd);
  if (hit && now - hit.at < TTL) return hit.value;
  const value = await fetchRepo(cwd, exec);
  cache.set(cwd, { at: now, value });
  return value;
}

export function attribute(metas, repo) {
  const out = new Map();
  const newest = metas.reduce((a, b) => (b.mtimeMs > (a?.mtimeMs ?? -Infinity) ? b : a), null);
  for (const m of metas) {
    out.set(m.sessionId, {
      unpushed: repo && m.branch && m.branch === repo.branch ? repo.ahead : 0,
      dirty: Boolean(repo?.dirty && m === newest),
      prs: (repo?.prs || []).filter((p) => p.headRefName === m.branch).map(({ number, title, url }) => ({ number, title, url })),
    });
  }
  return out;
}
