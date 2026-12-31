import { type ChildProcess, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { run } from '../run';
import type { RemoteKey, Television, Versions } from './app';

const SHARED = '/mnt/c/kroma-trials';
const SCRIPT = 'windows-hands.ps1';
const PICTURE = join(SHARED, 'screen.png');
const LOG = join(SHARED, 'app.log');
const KEYS: Record<RemoteKey, number> = {
  Up: 0x26,
  Down: 0x28,
  Left: 0x25,
  Right: 0x27,
  Enter: 0x0d,
  Back: 0x1b,
  PlayPause: 0x20,
};
const CRASHED = /panicked|init failed|unhandled|uncaught|TypeError|ReferenceError/i;

type Hands = (verb: string, rest?: string) => Promise<string>;

function forWindows(file: string): string {
  return run('wslpath', ['-w', file]).trim();
}

function startHands(): { readonly child: ChildProcess; readonly ask: Hands } {
  mkdirSync(SHARED, { recursive: true });
  copyFileSync(join(import.meta.dirname, SCRIPT), join(SHARED, SCRIPT));
  const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File'];
  const child = spawn('powershell.exe', [...args, forWindows(join(SHARED, SCRIPT))], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const answers = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  return {
    child,
    ask: async (verb, rest = '') => {
      child.stdin.write(`${verb}\t${rest}\n`);
      const { value = '' } = await answers.next();
      const [how, said = ''] = String(value).split('\t');
      if (how !== 'ok') {
        throw new Error(`Windows: ${said || 'its hands are gone'}`);
      }
      return said;
    },
  };
}

/** The app of the Windows installer, on the Windows computer this Linux runs in. */
export function windowsApp({ now, released }: Versions): Television {
  let hands: ReturnType<typeof startHands> | undefined;
  const ask: Hands = (verb, rest) => {
    hands ??= startHands();
    return hands.ask(verb, rest);
  };
  const install = async (setup: string) => {
    const here = join(SHARED, 'setup.exe');
    mkdirSync(SHARED, { recursive: true });
    copyFileSync(setup, here);
    await ask('install', forWindows(here));
  };
  const openNew = async (setup: string) => {
    await install(setup);
    await ask('forget');
    await ask('open');
  };
  const update = async (older: string, useIt: () => Promise<void>) => {
    await openNew(older);
    await useIt();
    await install(now);
    await ask('open');
  };
  return {
    name: 'Windows app',
    open: () => openNew(now),
    update: released === undefined ? undefined : (useIt) => update(released, useIt),
    reopen: async () => {
      await ask('close');
      await ask('open');
    },
    press: async (...keys) => {
      for (const key of keys) {
        await ask('press', String(KEYS[key]));
      }
    },
    picture: async (file) => {
      await ask('picture', forWindows(PICTURE));
      copyFileSync(PICTURE, file);
    },
    trouble: async () => {
      const crashes = await ask('crashes');
      const lines = existsSync(LOG) ? readFileSync(LOG, 'utf8').split('\n') : [];
      return [...lines.filter((line) => CRASHED.test(line)), ...(crashes === '' ? [] : [crashes])];
    },
    close: async () => {
      await ask('close');
      hands?.child.kill();
    },
  };
}
