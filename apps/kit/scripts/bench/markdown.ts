import type { BenchReport, SceneCost } from '../../src/bench/report';
import {
  apart,
  type BuildResult,
  type Cost,
  costsOf,
  type Measured,
  middleCosts,
  type Weight,
} from './result';

type Runs = readonly BenchReport[];

const LISTED = 15;

const total = (scenes: readonly SceneCost[], cost: Cost) =>
  scenes.reduce((sum, scene) => sum + scene[cost], 0);

const millis = (value: number) => `${value.toFixed(2)} ms`;

const kilobytes = (bytes: number) => `${(bytes / 1024).toFixed(1)} kB`;

function change(before: number, after: number): string {
  const share = before === 0 ? 0 : (after - before) / before;
  return `${share > 0 ? '+' : ''}${(share * 100).toFixed(1)}%`;
}

const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;

function table(head: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const rule = head.map((_, at) => (at === 0 ? '---' : '---:'));
  return [line(head), line(rule), ...rows.map(line)];
}

function failures(runs: Runs): string[] {
  const failed: Record<string, string> = Object.assign({}, ...runs.map((run) => run.failed));
  const broken = Object.entries(failed).map(([id, why]) => `- ${id}: ${why}`);
  return broken.length === 0 ? [] : ['', 'Not measured:', '', ...broken];
}

function costliest(scenes: readonly SceneCost[]): string[] {
  const rows = [...scenes]
    .sort((a, b) => b.mount + b.update - (a.mount + a.update))
    .slice(0, LISTED)
    .map(({ id, mount, update }) => [id, millis(mount), millis(update)]);
  return table(['Component', 'Appears', 'Renders again'], rows);
}

function costSection({ surface, runs }: Measured): string[] {
  const scenes = middleCosts(runs);
  const appears = millis(total(scenes, 'mount'));
  const again = millis(total(scenes, 'update'));
  return [
    '',
    `## ${surface}`,
    '',
    `Every component once: ${appears} to appear, ${again} to render again.`,
    '',
    ...costliest(scenes),
    ...failures(runs),
  ];
}

const weighs = ({ jsGzip, css }: Weight) => [
  '',
  `JavaScript ${kilobytes(jsGzip)} gzipped, CSS ${kilobytes(css)}.`,
];

/** One build on its own: its weight, and on each surface what costs the most. */
export function costReport({ name, weight, measured }: BuildResult): string {
  const size = weight ? weighs(weight) : [];
  return [`# Kit performance, ${name}`, ...size, ...measured.flatMap(costSection), ''].join('\n');
}

function totals(before: Runs, after: Runs): string[] {
  const row = (label: string, cost: Cost) => {
    const [was, is] = [total(middleCosts(before), cost), total(middleCosts(after), cost)];
    return [label, millis(was), millis(is), change(was, is)];
  };
  const rows = [row('Appears', 'mount'), row('Renders again', 'update')];
  return table(['Every component once', 'Before', 'After', 'Change'], rows);
}

function moved(before: Runs, after: Runs): string[] {
  const was = new Map(middleCosts(before).map((scene) => [scene.id, scene.mount]));
  const rows = middleCosts(after)
    .map(({ id, mount }) => ({ id, old: was.get(id) ?? 0, mount }))
    .filter(({ id }) => apart(costsOf(before, id, 'mount'), costsOf(after, id, 'mount')))
    .sort((a, b) => Math.abs(b.mount - b.old) - Math.abs(a.mount - a.old))
    .slice(0, LISTED)
    .map(({ id, old, mount }) => [id, millis(old), millis(mount), change(old, mount)]);
  return rows.length === 0
    ? ['No component moved by more than its own runs do.']
    : table(['Component appears', 'Before', 'After', 'Change'], rows);
}

function sizes(before: Weight | null, after: Weight | null): string[] {
  if (!before || !after) {
    return [];
  }
  const row = (label: string, key: keyof Weight) => [
    label,
    kilobytes(before[key]),
    kilobytes(after[key]),
    change(before[key], after[key]),
  ];
  const rows = [row('JavaScript', 'js'), row('JavaScript, gzipped', 'jsGzip'), row('CSS', 'css')];
  return ['', ...table(['Build', 'Before', 'After', 'Change'], rows)];
}

/** Two builds side by side: their weight, and on each surface the total and the
 *  components that moved the most. */
export function changeReport(before: BuildResult, after: BuildResult): string {
  const sections = after.measured.flatMap(({ surface, runs }) => {
    const was = before.measured.find((entry) => entry.surface === surface)?.runs;
    return was
      ? ['', `## ${surface}`, '', ...totals(was, runs), '', ...moved(was, runs), ...failures(runs)]
      : [];
  });
  const title = `# Kit performance, ${before.name} to ${after.name}`;
  return [title, ...sizes(before.weight, after.weight), ...sections, ''].join('\n');
}
