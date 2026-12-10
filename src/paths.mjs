import { join } from 'node:path';

export function paths(env = process.env) {
  const home = env.HOME || env.USERPROFILE || '.';
  const configDir = join(env.XDG_CONFIG_HOME || join(home, '.config'), 'session-board');
  return {
    config: join(configDir, 'config.json'),
    state: join(configDir, 'state.json'),
    cacheDir: join(env.XDG_CACHE_HOME || join(home, '.cache'), 'session-board'),
    projectsDir: join(env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'projects'),
  };
}
