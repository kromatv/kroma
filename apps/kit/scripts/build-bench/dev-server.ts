import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const ADDRESS = /Local:\s+(http:\S+)/;

/** A dev server of the web client, from a clean start. */
export interface DevServer {
  readonly address: string;
  readonly close: () => void;
}

/** Starts the web client of `repo` with nothing kept from an earlier start. */
export function startDevServer(repo: string): Promise<DevServer> {
  const cwd = join(repo, 'clients/web');
  rmSync(join(cwd, 'node_modules/.vite'), { recursive: true, force: true });
  const vite = spawn(process.execPath, ['x', 'vite', 'dev'], {
    cwd,
    detached: true,
    env: { ...process.env, NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const close = () => {
    if (vite.pid && vite.exitCode === null) {
      process.kill(-vite.pid);
    }
  };
  return new Promise((resolve, reject) => {
    let said = '';
    vite.stderr.on('data', (words) => {
      said += words;
    });
    vite.stdout.on('data', (words) => {
      said += words;
      const [, address] = ADDRESS.exec(said) ?? [];
      if (address) {
        resolve({ address, close });
      }
    });
    vite.once('exit', (code) => reject(new Error(`the dev server stopped (${code})\n${said}`)));
  });
}
