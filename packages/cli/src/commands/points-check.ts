import { spawnSync } from 'node:child_process';
import {
  CORE_DEFINER,
  compareRaw,
  definerFindings,
  type Finding,
  pinAgainstSource,
  pinFindings,
  type PointsFile,
  releaseFindings,
} from '@kromatv/registry';
import {
  contractsOf,
  parseContract,
  POINTS_DIR,
  type ReadContract,
  readContract,
  sourcePath,
} from '../point-files';
import type { Project } from '../project';
import { style } from '../style';

const error = (text: string): Finding => ({ level: 'error', text });

function sourceOf(definer: string, pin: ReadContract, dir: string): ReadContract | null {
  const path = sourcePath(definer, dir);
  return path === null || path === pin.path ? null : readContract(path);
}

function againstSources(contracts: ReadonlyMap<string, ReadContract>, project: Project): Finding[] {
  return [...contracts].flatMap(([definer, pin]) => {
    if (definer === project.manifest.id || !pin.file) {
      return [];
    }
    const source = sourceOf(definer, pin, project.dir);
    return source?.file ? pinAgainstSource(pin.file, source.file) : [];
  });
}

function usable(
  contracts: ReadonlyMap<string, ReadContract>,
  dir: string,
): Map<string, PointsFile> {
  const files = new Map<string, PointsFile>();
  for (const [definer, read] of contracts) {
    if (read.file) {
      files.set(definer, read.file);
    }
  }
  const core = files.has(CORE_DEFINER) ? null : sourcePath(CORE_DEFINER, dir);
  const shipped = core ? readContract(core).file : null;
  if (shipped) {
    files.set(CORE_DEFINER, shipped);
  }
  return files;
}

function git(dir: string, args: readonly string[]): string | null {
  const run = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  return run.status === 0 ? run.stdout : null;
}

/** The definer's contract at its latest release tag, `<id>@<version>`, when
 *  the module is in a git repository that has one. */
function released(project: Project): { tag: string; file: PointsFile } | null {
  const { id } = project.manifest;
  const tags = git(project.dir, ['tag', '--list', `${id}@*`]) ?? '';
  const latest = tags
    .split('\n')
    .map((t) => t.trim())
    .filter((t) => t.startsWith(`${id}@`))
    .sort((a, b) => compareRaw(a.slice(id.length + 1), b.slice(id.length + 1)))
    .pop();
  const text = latest ? git(project.dir, ['show', `${latest}:./${POINTS_DIR}/${id}.json`]) : null;
  const file = latest && text ? parseContract(latest, text).file : null;
  return latest && file ? { tag: latest, file } : null;
}

/** Everything `kroma check` finds in a module's contracts: each file valid,
 *  `definesPoints` against the module's own contract and that contract against
 *  its last release, `contributes` and `consumes` against the pins, and each
 *  pin against its definer's file. */
export function pointsFindings(project: Project): Finding[] {
  const contracts = contractsOf(project.dir);
  const files = usable(contracts, project.dir);
  const own = files.get(project.manifest.id) ?? null;
  const last = own ? released(project) : null;
  return [
    ...[...contracts.values()].flatMap((c) =>
      c.problems.map((p) => error(p.replace(`${project.dir}/`, ''))),
    ),
    ...definerFindings(project.manifest, own),
    ...pinFindings(project.manifest, files),
    ...againstSources(contracts, project),
    ...(own && last ? releaseFindings(last.file, own, last.tag) : []),
  ];
}

/** `pointsFindings` for `kroma check`: prints the warnings and notes under the
 *  module's heading, and returns the errors as problems. */
export function pointProblems(project: Project): string[] {
  const findings = pointsFindings(project);
  for (const finding of findings.filter((f) => f.level !== 'error')) {
    const label = finding.level === 'warning' ? style.yellow('warning') : style.dim('note');
    console.log(`  ${label} ${finding.text}`);
  }
  return findings
    .filter((f) => f.level === 'error')
    .map((f) => `${project.manifest.id}: ${f.text}`);
}
