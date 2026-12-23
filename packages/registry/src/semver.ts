// Ordering for module versions. Modules release on their own tags now, so the
// pipeline has to answer "is this newer than what is published?" before it can
// decide to publish at all - and it must refuse a version that went backwards
// rather than quietly overwrite a release with older bytes.
//
// Deliberately narrow: `major.minor.patch` with an optional prerelease, which is
// what `modules validate` already accepts. Build metadata is ignored, per semver.

export interface Version {
  major: number;
  minor: number;
  patch: number;
  // Empty for a release; `["nightly", 3]` for `-nightly.3`.
  prerelease: (string | number)[];
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** `null` when `raw` is not a version this pipeline will publish. */
export function parse(raw: string): Version | null {
  const m = SEMVER.exec(raw.trim());
  if (!m) {
    return null;
  }
  const [, major, minor, patch, pre] = m;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    prerelease: pre ? pre.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [],
  };
}

function sign(a: string | number, b: string | number): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

// Numeric identifiers rank below alphanumeric ones, and compare numerically.
function comparePart(a: string | number, b: string | number): number {
  const aNum = typeof a === 'number';
  const bNum = typeof b === 'number';
  if (aNum && bNum) {
    return sign(a, b);
  }
  if (aNum !== bNum) {
    return aNum ? -1 : 1;
  }
  return sign(String(a), String(b));
}

function comparePrerelease(a: Version['prerelease'], b: Version['prerelease']): number {
  // A prerelease is LOWER than the release it leads to, so "has none" wins.
  if (a.length === 0 || b.length === 0) {
    return sign(b.length, a.length);
  }
  for (const [at, part] of a.entries()) {
    const other = b[at];
    const order = other === undefined ? 1 : comparePart(part, other);
    if (order !== 0) {
      return order;
    }
  }
  // A shorter prerelease chain is the lower one: 1.0.0-a < 1.0.0-a.1.
  return sign(a.length, b.length);
}

/** Negative / zero / positive, the `Array.sort` contract. */
function compare(a: Version, b: Version): number {
  return (
    sign(a.major, b.major) ||
    sign(a.minor, b.minor) ||
    sign(a.patch, b.patch) ||
    comparePrerelease(a.prerelease, b.prerelease)
  );
}

/** Compares two raw strings; unparseable ones sort below anything valid. */
export function compareRaw(a: string, b: string): number {
  const [x, y] = [parse(a), parse(b)];
  return x && y ? compare(x, y) : sign(Number(x !== null), Number(y !== null));
}

const PREFIXES = ['^', '~', '>='] as const;

type Operator = (typeof PREFIXES)[number] | '=';

function operatorOf(range: string): Operator {
  return PREFIXES.find((prefix) => range.startsWith(prefix)) ?? '=';
}

const stable = (major: number, minor: number, patch: number): Version => ({
  major,
  minor,
  patch,
  prerelease: [],
});

// Caret is compatible within the left-most non-zero segment; tilde within the minor.
function upperBound(operator: '^' | '~', base: Version): Version {
  if (operator === '~') {
    return stable(base.major, base.minor + 1, 0);
  }
  if (base.major > 0) {
    return stable(base.major + 1, 0, 0);
  }
  if (base.minor > 0) {
    return stable(0, base.minor + 1, 0);
  }
  return stable(0, 0, base.patch + 1);
}

const sameTuple = (a: Version, b: Version) =>
  a.major === b.major && a.minor === b.minor && a.patch === b.patch;

const ANY_RELEASE: ReadonlySet<string> = new Set(['', '*', 'latest']);

const isRelease = (version: Version) => version.prerelease.length === 0;

function within(version: Version, operator: Operator, base: Version): boolean {
  const order = compare(version, base);
  if (operator === '=') {
    return order === 0;
  }
  if (operator === '>=') {
    return order >= 0;
  }
  return order >= 0 && compare(version, upperBound(operator, base)) < 0;
}

/**
 * Whether `version` is inside `range`, for the operators the manifests use
 * (exact, `^`, `~`, `>=`, `*`). Pre-releases stay opt-in exactly as npm has
 * them: `^0.1.0` never matches `0.2.0-beta.1`, and a pre-release only satisfies
 * a range whose own comparator is a pre-release of the same `x.y.z`. An
 * unparseable version or comparator satisfies nothing.
 */
export function satisfies(version: string, range: string): boolean {
  const parsed = parse(version);
  if (!parsed) {
    return false;
  }
  const wanted = range.trim();
  if (ANY_RELEASE.has(wanted)) {
    return isRelease(parsed);
  }
  const operator = operatorOf(wanted);
  const base = parse(operator === '=' ? wanted : wanted.slice(operator.length));
  if (!base) {
    return false;
  }
  const optedIn = isRelease(parsed) || (!isRelease(base) && sameTuple(parsed, base));
  return optedIn && within(parsed, operator, base);
}

const LOWER_BOUND = /^(?:>=|\^|~|=)?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/;

/**
 * The lowest version a range admits: the base of a `>=`, `^`, `~` or exact
 * comparator, or a bare version, which a server reads as a floor. With several
 * comparators (`>=0.2.0, <0.4.0`), the highest of their lower bounds. `null`
 * when the range sets no floor (`*`, `<1.0.0`) or has a comparator this cannot
 * read, so a caller never refuses on a guess.
 */
export function floorOf(range: string): string | null {
  const tokens = range
    .trim()
    .replaceAll(/(>=|<=|[<>=^~])\s+/g, '$1')
    .split(/[\s,]+/)
    .filter(Boolean);
  let floor: string | null = null;
  for (const token of tokens) {
    if (token.startsWith('<') || token === '*') {
      continue;
    }
    const base = LOWER_BOUND.exec(token)?.[1];
    if (!base) {
      return null;
    }
    if (floor === null || compareRaw(base, floor) > 0) {
      floor = base;
    }
  }
  return floor;
}

/**
 * The named channel a version belongs to: `latest` for a stable release, its
 * first pre-release identifier (`beta`, `rc`, `nightly`…) otherwise, and `null`
 * for a pre-release that names none (`1.0.0-1`) or a version that is not semver.
 */
export function channelOf(version: string): string | null {
  const parsed = parse(version);
  if (!parsed) {
    return null;
  }
  const [first] = parsed.prerelease;
  if (first === undefined) {
    return 'latest';
  }
  return typeof first === 'string' ? first : null;
}
