import { median } from '../../src/bench/run';
import { change, kilobytes, table } from '../bench/table';
import type { Benched, Run } from './result';

const seconds = (millis: number) => `${(millis / 1000).toFixed(2)} s`;

interface Line {
  readonly label: string;
  readonly of: (run: Run) => number | null;
  readonly write: (value: number) => string;
}

const COSTS: readonly Line[] = [
  { label: 'Production build', of: ({ build }) => build, write: seconds },
  { label: 'JavaScript, gzipped', of: ({ jsGzip }) => jsGzip, write: kilobytes },
  { label: 'CSS', of: ({ css }) => css, write: kilobytes },
  { label: 'First page of the dev server', of: ({ first }) => first, write: seconds },
  { label: 'Page reload', of: ({ again }) => again, write: seconds },
];

const saveLines = (runs: readonly Run[]): Line[] =>
  runs.slice(0, 1).flatMap((run) =>
    run.saves.map(({ what }) => ({
      label: `Save ${what}`,
      of: ({ saves }) => saves.find((save) => save.what === what)?.took ?? null,
      write: seconds,
    })),
  );

function middle(runs: readonly Run[], { of }: Line): number | null {
  const values = runs.map(of).filter((value) => value !== null);
  return values.length === 0 ? null : median(values);
}

const cell = (value: number | null, { write }: Line) => (value === null ? 'never' : write(value));

function reloading({ name, runs }: Benched): string[] {
  const reloads = runs.flatMap(({ saves }) => saves.filter((save) => save.reloads > 0));
  const what = [...new Set(reloads.map((save) => save.what))];
  return what.length === 0 ? [] : ['', `The page reloads in ${name} on saving ${what.join(', ')}.`];
}

/** One copy of the repository on its own. */
export function costReport(benched: Benched): string {
  const { name, runs } = benched;
  const rows = [...COSTS, ...saveLines(runs)].map((line) => [
    line.label,
    cell(middle(runs, line), line),
  ]);
  const heading = [`# Web client, ${name}`, ''];
  return [...heading, ...table(['', 'Time or size'], rows), ...reloading(benched), ''].join('\n');
}

/** Two copies side by side. */
export function changeReport(before: Benched, after: Benched): string {
  const rows = [...COSTS, ...saveLines(after.runs)].map((line) => {
    const [was, is] = [middle(before.runs, line), middle(after.runs, line)];
    const moved = was === null || is === null ? '' : change(was, is);
    return [line.label, cell(was, line), cell(is, line), moved];
  });
  return [
    `# Web client, ${before.name} to ${after.name}`,
    '',
    ...table(['', 'Before', 'After', 'Change'], rows),
    ...reloading(before),
    ...reloading(after),
    '',
  ].join('\n');
}
