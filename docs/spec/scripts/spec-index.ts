#!/usr/bin/env bun
/**
 * Build a machine-readable index of every requirement in the KROMA spec.
 *
 * An agent (or a person) resolves any requirement ID to its exact location in
 * one lookup instead of grepping prose: read `docs/spec/requirements.json`,
 * find the ID, jump to `file` + `line`. The human-facing `docs/spec/INDEX.md`
 * is generated from the same data so the two never drift.
 *
 * The spec is organised into *spaces*: each domain is a folder under docs/spec/
 * (its landing chapter is that folder's README.md, and it may hold any number of
 * further chapter files). A flat `docs/spec/foo.md` is treated as its own space.
 *
 * There is no hardcoded list of domains or prefixes. A space's prefix is whatever
 * its requirements use; the script discovers it. The only rules it enforces are
 * the ones that keep IDs unambiguous:
 *   - a space uses exactly one prefix (every chapter in the folder agrees),
 *   - a prefix belongs to exactly one space (no two spaces sharing a prefix),
 *   - every requirement ID is unique, and every line carries a valid status.
 * Adding a domain is just adding a folder and picking a prefix - no code change.
 *
 * Two modes:
 *   default   - regenerate requirements.json + INDEX.md on disk.
 *   --check    - verify only. Writes nothing; exits non-zero if the committed
 *                artefacts are stale or any requirement is invalid. Run before
 *                opening a PR.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chapters, SPEC_DIR } from './chapters.ts';
import { indexPage } from './index-page.ts';
import { collect } from './requirements.ts';

interface Artefact {
  path: string;
  wanted: string;
}

const bullets = (lines: readonly string[]): string => lines.map((line) => `  ✗ ${line}`).join('\n');

async function isStale({ path, wanted }: Artefact): Promise<boolean> {
  return (await readFile(path, 'utf8').catch(() => null)) !== wanted;
}

async function staleness(artefacts: readonly Artefact[]): Promise<string | null> {
  const stale = await Promise.all(artefacts.map(isStale));
  const paths = artefacts.filter((_, at) => stale[at]).map(({ path }) => path);
  return paths.length > 0
    ? `Spec index is out of date:\n${bullets(paths)}\nRun \`bun run spec:index\` and commit the result.`
    : null;
}

const { reqs, errors } = collect(await chapters());

const artefacts: Artefact[] = [
  { path: join(SPEC_DIR, 'requirements.json'), wanted: `${JSON.stringify(reqs, null, 2)}\n` },
  { path: join(SPEC_DIR, 'INDEX.md'), wanted: indexPage(reqs) },
];

const check = process.argv.includes('--check');
const unreadable = errors.length > 0 ? `Spec index found problems:\n${bullets(errors)}` : null;
const problem = unreadable ?? (check ? await staleness(artefacts) : null);

if (problem !== null) {
  console.error(problem);
  process.exit(1);
}

if (check) {
  console.log(`Spec index: ${reqs.length} requirement(s), up to date.`);
} else {
  await Promise.all(artefacts.map(({ path, wanted }) => writeFile(path, wanted)));
  console.log(`Spec index: ${reqs.length} requirement(s) written to requirements.json + INDEX.md.`);
}
