import { REPO, workspace, writeTypes } from '@kromatv/i18n-tools';
import { run } from './run.ts';

const sets = workspace();
const [set] = sets;

function print(text: string): void {
  process.stdout.write(`${text}\n`);
}

function ask(question: string, suggestion?: string): string | null {
  return process.stdin.isTTY ? prompt(question, suggestion) : null;
}

try {
  if (!set) {
    throw new Error('no messages in this checkout');
  }
  process.exitCode = run(process.argv.slice(2), { root: REPO, set, print, ask });
  writeTypes(sets);
} catch (error) {
  print(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
