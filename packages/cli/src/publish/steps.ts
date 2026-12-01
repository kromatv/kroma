import { existsSync, readFileSync } from 'node:fs';
import type { Change, GitHub, Release } from './github';
import type { Checked } from './release-check';

/** One write `kroma publish` makes, planned in full before the first one runs. */
export type Step =
  | { kind: 'release'; tag: string; name: string; body: string }
  | { kind: 'upload'; tag: string; name: string; path: string }
  | { kind: 'commit'; change: Change }
  | { kind: 'pages'; branch: string };

type Of<K extends Step['kind']> = Extract<Step, { kind: K }>;

/** The release and the uploads one checked bundle still needs. */
export function releaseSteps(checked: Checked, registry: string): Step[] {
  if (!checked.upload) {
    return [];
  }
  const { manifest, file, path } = checked.bundle;
  const steps: Step[] = [];
  if (!checked.release) {
    steps.push({
      kind: 'release',
      tag: checked.tag,
      name: `${manifest.name} ${manifest.version}`,
      body: `Add ${registry} under Admin > Modules > Registries to install it.`,
    });
  }
  steps.push({ kind: 'upload', tag: checked.tag, name: file, path });
  const sum = `${file}.sha256`;
  if (existsSync(`${path}.sha256`) && !checked.release?.assets.some((a) => a.name === sum)) {
    steps.push({ kind: 'upload', tag: checked.tag, name: sum, path: `${path}.sha256` });
  }
  return steps;
}

function uploadLine(step: Of<'upload'>): string {
  if (!step.name.endsWith('.kmod')) {
    return `upload   ${step.name}`;
  }
  const kb = Math.max(1, Math.round(readFileSync(step.path).length / 1024));
  return `upload   ${step.name} (${kb} KB)`;
}

const lines: { [K in Step['kind']]: (step: Of<K>, repo: string) => string } = {
  release: (step, repo) => `release  ${step.tag} on github.com/${repo}`,
  upload: uploadLine,
  commit: (step) => `pages    ${step.change.files.size} files to ${step.change.branch}`,
  pages: (step) => `pages    serve ${step.branch} on GitHub Pages`,
};

/** One line per step, as `--dry-run` prints them and a real run reports them. */
export function describeStep<K extends Step['kind']>(step: Of<K>, repo: string): string {
  const line: (one: Of<K>, on: string) => string = lines[step.kind];
  return line(step, repo);
}

interface Run {
  gh: GitHub;
  made: Map<string, Release>;
}

async function releaseFor(run: Run, tag: string): Promise<Release> {
  const release = run.made.get(tag) ?? (await run.gh.release(tag));
  if (!release) {
    throw new Error(`no release ${tag} to upload to`);
  }
  return release;
}

const actions: { [K in Step['kind']]: (step: Of<K>, run: Run) => Promise<unknown> } = {
  release: async (step, run) =>
    run.made.set(step.tag, await run.gh.createRelease(step.tag, step.name, step.body)),
  upload: async (step, run) =>
    run.gh.upload(await releaseFor(run, step.tag), {
      name: step.name,
      bytes: readFileSync(step.path),
    }),
  commit: (step, run) => run.gh.commit(step.change),
  pages: (step, run) => run.gh.enablePages(step.branch),
};

function act<K extends Step['kind']>(step: Of<K>, run: Run): Promise<unknown> {
  const action: (one: Of<K>, on: Run) => Promise<unknown> = actions[step.kind];
  return action(step, run);
}

/** Runs the steps one after the other, printing each as it starts. */
export function runSteps(gh: GitHub, steps: readonly Step[]): Promise<unknown> {
  const run: Run = { gh, made: new Map() };
  return steps.reduce<Promise<unknown>>(
    (previous, step) =>
      previous.then(() => {
        console.log(`  ${describeStep(step, gh.repo)}`);
        return act(step, run);
      }),
    Promise.resolve(),
  );
}
