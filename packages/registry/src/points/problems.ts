import type { Manifest } from '../manifest/manifest.ts';
import { type Change, changesOf, compat, slotAt, slotChangesOf } from './compat.ts';
import { CORE_DEFINER, type PointContract, type PointsFile, splitPoint } from './file.ts';

/** One thing `kroma check` reports about a module's contracts. An error fails
 *  the check; a warning and a note do not. */
export interface Finding {
  level: 'error' | 'warning' | 'note';
  text: string;
}

const error = (text: string): Finding => ({ level: 'error', text });
const warning = (text: string): Finding => ({ level: 'warning', text });
const note = (text: string): Finding => ({ level: 'note', text });

const listed = (changes: readonly Change[]): string =>
  changes.map((c) => `${c.at} ${c.what}`).join('; ');

const breakingOf = (changes: readonly Change[]): Change[] =>
  changes.filter((c) => c.level === 'breaking');

type PointDef = NonNullable<Manifest['definesPoints']>[number];

function methodFindings(
  at: string,
  declared: readonly string[],
  contract: PointContract,
): Finding[] {
  const unknown = declared.filter((m) => !(m in contract.methods));
  const missing = Object.entries(contract.methods)
    .filter(([m, def]) => !def.optional && !declared.includes(m))
    .map(([m]) => m);
  return [
    ...unknown.map((m) => error(`${at}: declares method ${m}, which the contract lacks`)),
    ...missing.map((m) => error(`${at}: the contract's method ${m} is not in definesPoints`)),
  ];
}

function definedFindings(id: string, def: PointDef, source: PointsFile): Finding[] {
  const at = `${id}/${def.name}`;
  const contract = source.points[def.name];
  if (!contract) {
    return [error(`${at}: in definesPoints but not in the contract`)];
  }
  const major = def.version ?? 1;
  const version =
    major === contract.version
      ? []
      : [error(`${at}: definesPoints says major ${major}, the contract ${contract.version}`)];
  return [...version, ...methodFindings(at, def.methods ?? [], contract)];
}

/** Where a definer's `definesPoints` and its own contract file disagree: a
 *  point or a required method on one side only, or a different major. */
export function definerFindings(manifest: Manifest, source: PointsFile | null): Finding[] {
  const { id } = manifest;
  const defined = manifest.definesPoints ?? [];
  if (!source) {
    return defined.length > 0
      ? [warning(`${id}: defines points but has no points/${id}.json`)]
      : [];
  }
  if (source.definer !== id) {
    return [error(`points/${id}.json: its definer is ${source.definer}, not ${id}`)];
  }
  const undeclared = Object.keys(source.points).filter((p) => !defined.some((d) => d.name === p));
  return [
    ...undeclared.map((p) => error(`${id}/${p}: in the contract but not in definesPoints`)),
    ...defined.flatMap((def) => definedFindings(id, def, source)),
  ];
}

interface Speaks {
  point: string;
  version?: number | string | null;
  id?: string | null;
  verb: 'contributes' | 'consumes';
}

function speaks(manifest: Manifest): Speaks[] {
  return [
    ...(manifest.contributes ?? []).map((c): Speaks => ({
      point: c.point,
      version: c.version,
      id: c.id,
      verb: 'contributes',
    })),
    ...(manifest.consumes ?? []).map((c): Speaks => ({
      point: c.point,
      version: c.version,
      id: c.id,
      verb: 'consumes',
    })),
  ];
}

const RANGE = /^(\^|~|>=|=)?(\d+)(?:\.\d+\.\d+)?$/;

function majorFits(major: number, range: string): boolean {
  const match = RANGE.exec(range.trim());
  if (!match) {
    return true;
  }
  const floor = Number(match[2]);
  return match[1] === '>=' ? major >= floor : major === floor;
}

function versionFindings(entry: Speaks, contract: PointContract): Finding[] {
  const { version } = entry;
  const fits =
    typeof version === 'string'
      ? majorFits(contract.version, version)
      : (version ?? 1) === contract.version || entry.verb === 'consumes';
  if (fits) {
    return [];
  }
  const said = `${entry.verb} ${entry.point} ${version ?? 1}`;
  return [error(`${said}: the pinned contract is major ${contract.version}`)];
}

function idFindings(entry: Speaks, contract: PointContract): Finding[] {
  const named = contract.answers === 'named';
  if (entry.verb !== 'contributes' || named === Boolean(entry.id)) {
    return [];
  }
  const want = named ? 'needs an id' : `takes no id: it answers ${contract.answers}`;
  return [error(`contributes ${entry.point}: this point ${want}`)];
}

function entryFindings(entry: Speaks, file: PointsFile): Finding[] {
  const { definer, local } = splitPoint(entry.point);
  const contract = file.points[local];
  if (!contract) {
    return [error(`${entry.verb} ${entry.point}: points/${definer}.json has no point ${local}`)];
  }
  return [...versionFindings(entry, contract), ...idFindings(entry, contract)];
}

function unpinned(definers: readonly string[]): Finding[] {
  return [...new Set(definers)].map((definer) =>
    warning(
      `no points/${definer}.json for the points of ${definer} it speaks; run \`kroma point add ${definer}\``,
    ),
  );
}

/** Where a module's `contributes` and `consumes` disagree with the contracts it
 *  pinned: a major or an id the point does not take, or a point the pin lacks.
 *  `pins` maps a definer to its file, the module's own and the core's included.
 *  A definer with no file is warned about once; the core and the module itself
 *  are not, since no module pins either. */
export function pinFindings(manifest: Manifest, pins: ReadonlyMap<string, PointsFile>): Finding[] {
  const missing: string[] = [];
  const found = speaks(manifest).flatMap((entry) => {
    const { definer } = splitPoint(entry.point);
    const file = pins.get(definer);
    if (!file && definer !== CORE_DEFINER && definer !== manifest.id) {
      missing.push(definer);
    }
    return file ? entryFindings(entry, file) : [];
  });
  return [...unpinned(missing), ...found];
}

interface Versions {
  version: number;
  revision: number;
}

interface Against {
  at: string;
  old: Versions;
  now: Versions | undefined;
  changes: Change[];
}

type Pair = Against & { now: Versions };

interface Where {
  point: (local: string) => string;
  slot: (local: string) => string;
}

interface Section {
  old: Readonly<Record<string, Versions>>;
  next: Readonly<Record<string, Versions>>;
  at: (local: string) => string;
  changes: (local: string) => Change[];
}

function sectionPairs({ old, next, at, changes }: Section): Against[] {
  return Object.entries(old).map(([local, contract]) => ({
    at: at(local),
    old: contract,
    now: next[local],
    changes: changes(local),
  }));
}

function against(old: PointsFile, next: PointsFile, where: Where): Against[] {
  const changes = compat(old, next);
  return [
    ...sectionPairs({
      old: old.points,
      next: next.points,
      at: where.point,
      changes: (local) => changesOf(changes, local),
    }),
    ...sectionPairs({
      old: old.slots ?? {},
      next: next.slots ?? {},
      at: where.slot,
      changes: (local) => slotChangesOf(changes, local),
    }),
  ];
}

function samePinFindings({ at, old, now, changes }: Pair): Finding[] {
  if (old.revision > now.revision) {
    return [error(`${at}: pinned at revision ${old.revision}, which the definer never published`)];
  }
  if (old.revision === now.revision) {
    const edited = `${at}: differs from the definer at the same revision (${listed(changes)})`;
    return changes.length > 0 ? [error(edited)] : [];
  }
  const broken = breakingOf(changes);
  const behind = `${now.revision - old.revision} revision(s) behind; \`kroma point sync\` takes them`;
  const broke = `${at}: the definer broke major ${old.version} (${listed(broken)})`;
  return [...(broken.length > 0 ? [error(broke)] : []), note(`${at}: ${behind}`)];
}

function pinnedFindings(pair: Against): Finding[] {
  const { at, old, now } = pair;
  if (!now) {
    return [error(`${at}: the definer no longer defines it`)];
  }
  if (old.version > now.version) {
    return [error(`${at}: pinned at major ${old.version}, which the definer never published`)];
  }
  if (old.version < now.version) {
    return [note(`${at}: the definer is at major ${now.version}`)];
  }
  return samePinFindings({ ...pair, now });
}

/** How a pinned copy stands against the definer's file: behind it (a note), or
 *  broken by it within one major, or edited by hand (errors). */
export function pinAgainstSource(pin: PointsFile, source: PointsFile): Finding[] {
  const file = `points/${pin.definer}.json`;
  return against(pin, source, {
    point: (local) => `${file} ${local}`,
    slot: (local) => `${file} ${slotAt(local)}`,
  }).flatMap(pinnedFindings);
}

function releasedFindings(pair: Against, tag: string): Finding[] {
  const { at, old, now, changes } = pair;
  if (!now) {
    return [error(`${at}: removed since ${tag}`)];
  }
  if (now.version !== old.version) {
    const below = `${at}: major ${now.version} is below ${tag}'s ${old.version}`;
    return now.version > old.version ? [] : [error(below)];
  }
  const broken = breakingOf(changes);
  if (broken.length > 0) {
    return [
      error(`${at}: breaks major ${old.version} since ${tag} (${listed(broken)}); bump version`),
    ];
  }
  const bump = `${at}: changed since ${tag} (${listed(changes)}); bump revision`;
  return changes.length > 0 && now.revision <= old.revision ? [error(bump)] : [];
}

/** How a definer's file stands against the one it released at `tag`: a
 *  breaking change needs a new major, and any other change a new revision. */
export function releaseFindings(released: PointsFile, current: PointsFile, tag: string): Finding[] {
  return against(released, current, {
    point: (local) => `${current.definer}/${local}`,
    slot: (local) => slotAt(`${current.definer}/${local}`),
  }).flatMap((pair) => releasedFindings(pair, tag));
}
