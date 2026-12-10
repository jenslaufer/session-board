import { execFile } from 'node:child_process';

// Default exec: execFile with timeout; optional stdin input.
export function defaultExec(cmd, args = [], { cwd, timeout = 20000, input } = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(cmd, args, { cwd, timeout, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) =>
      err ? reject(Object.assign(err, { stderr })) : resolve({ stdout, stderr }));
    if (input !== undefined) child.stdin.end(input);
  });
}
