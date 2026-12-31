import { type ChildProcess, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { run } from '../run';

const SCRIPT = 'windows-hands.ps1';
const POWERSHELL = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File'];

/** The folder that Windows and the Linux beside it both reach. */
export const SHARED = '/mnt/c/kroma-trials';

/** The name Windows gives to a file of this Linux. */
export function forWindows(file: string): string {
  return run('wslpath', ['-w', file]).trim();
}

/** A script that runs on Windows and does what this Linux asks, one thing after the other. */
export interface WindowsHands {
  ask(verb: string, rest?: string): Promise<string>;
  stop(): void;
}

async function answerOf(answers: AsyncIterator<string>): Promise<string> {
  const { value = '' } = await answers.next();
  const [how, said = ''] = String(value).split('\t');
  if (how !== 'ok') {
    throw new Error(`Windows: ${said || 'its hands are gone'}`);
  }
  return said;
}

function startScript(shared: string): ChildProcess {
  mkdirSync(shared, { recursive: true });
  copyFileSync(join(import.meta.dirname, SCRIPT), join(shared, SCRIPT));
  return spawn('powershell.exe', [...POWERSHELL, forWindows(join(shared, SCRIPT))], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
}

/** Starts the script on the Windows computer this Linux runs in, from the folder both reach. */
export function windowsHands(shared: string): WindowsHands {
  const child = startScript(shared);
  const { stdin, stdout } = child;
  if (stdin === null || stdout === null) {
    throw new Error('Windows gave its hands no way to talk');
  }
  const answers = createInterface({ input: stdout })[Symbol.asyncIterator]();
  return {
    ask: (verb, rest = '') => {
      stdin.write(`${verb}\t${rest}\n`);
      return answerOf(answers);
    },
    stop: () => child.kill(),
  };
}
