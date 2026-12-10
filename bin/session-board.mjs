#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { networkInterfaces } from 'node:os';
import qrcode from 'qrcode-terminal';
import { paths } from '../src/paths.mjs';
import { loadConfig, loadState, saveState } from '../src/config.mjs';
import { createServer } from '../src/server.mjs';
import { createAuth, isLoopback } from '../src/auth.mjs';
import { scan } from '../src/scan.mjs';
import { createActions } from '../src/actions.mjs';
import { createArchive } from '../src/archive.mjs';
import { defaultExec } from '../src/exec.mjs';
import { join } from 'node:path';

const { values: a } = parseArgs({ options: { port: { type: 'string' }, host: { type: 'string' }, demo: { type: 'boolean' } } });
const p = paths();
const config = loadConfig(p.config);
const port = Number(a.port || config.port);
const host = a.host || config.host;

// Address to show for a wildcard bind: Tailscale (100.x) first, else first external IPv4.
function publicAddress() {
  const v4 = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  return v4.find((ip) => ip.startsWith('100.')) || v4[0] || host;
}

let auth = null;
if (!isLoopback(host)) {
  const state = loadState(p.state);
  auth = createAuth({ required: true, token: state.token });
  if (!state.token) saveState(p.state, { ...state, token: auth.token });
}

const deps = {
  exec: defaultExec,
  archive: a.demo ? undefined : createArchive({ projectsDir: p.projectsDir, indexPath: join(p.cacheDir, 'archive-index.json') }),
  actions: a.demo ? undefined : createActions({ config, statePath: p.state, configPath: p.config }),
  scan: () => scan({ projectsDir: p.projectsDir, config: loadConfig(p.config), state: loadState(p.state), cacheDir: p.cacheDir }),
};
createServer({ demo: a.demo, deps, config, auth }).listen(port, host, () => {
  const shown = host === '0.0.0.0' || host === '::' ? publicAddress() : host;
  const url = `http://${shown}:${port}/${auth ? `?t=${auth.token}` : ''}`;
  console.log(`Session-Board läuft: ${url}${a.demo ? '  (Beispieldaten)' : ''}`);
  if (auth) {
    console.log('Mit dem Handy scannen:');
    qrcode.generate(url, { small: true });
  }
});
