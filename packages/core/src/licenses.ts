import type { LicenseEntry, Licenses } from '@kromatv/client/licenses';

/** Where a package comes from: a Rust crate, an npm package, or a file the
 * repository vendors, like a font. */
export type PackageKind = LicenseEntry['kind'];

/** A kind of package the licenses page offers, and how many packages of it a
 * search matches. */
export interface KindCount {
  kind: PackageKind;
  count: number;
}

const KIND_ORDER: readonly PackageKind[] = ['crate', 'npm', 'asset'];

/** Where a link from a package leads: its page on the registry it comes from,
 * its repository on a forge KROMA can name, or any other source. */
export type PackageLinkKind = 'npm' | 'crates' | 'github' | 'gitlab' | 'source';

/** A page outside KROMA about a package. */
export interface PackageLink {
  kind: PackageLinkKind;
  href: string;
}

const REGISTRY: Partial<Record<PackageKind, { kind: PackageLinkKind; page: string }>> = {
  npm: { kind: 'npm', page: 'https://www.npmjs.com/package/' },
  crate: { kind: 'crates', page: 'https://crates.io/crates/' },
};

const VERSION_PATH: Record<string, string> = { npm: '/v/', crates: '/' };

const FORGES: readonly [PackageLinkKind, RegExp][] = [
  ['github', /^https:\/\/(www\.)?github\.com\//i],
  ['gitlab', /^https:\/\/(www\.)?gitlab\.com\//i],
];

/** The part of KROMA a licenses manifest was built for. */
export type LicenseSurface = 'server' | 'web';

/** One build's `third-party-licenses.json`, and what it was built for. */
export interface SurfaceLicenses {
  surface: LicenseSurface;
  licenses: Licenses;
}

/** A third-party package as the licenses page lists it: once, with every
 * build that ships it and the texts of its notice. */
export interface ShippedPackage {
  key: string;
  kind: PackageKind;
  name: string;
  version: string | null;
  license: string | null;
  source: string | null;
  texts: string[];
  surfaces: LicenseSurface[];
}

const WEB_ADDRESS = /^https?:\/\//i;

function packageOf(entry: LicenseEntry, build: SurfaceLicenses, key: string): ShippedPackage {
  return {
    key,
    kind: entry.kind,
    name: entry.name,
    version: entry.version,
    license: entry.license,
    source: entry.source !== null && WEB_ADDRESS.test(entry.source) ? entry.source : null,
    texts: entry.texts.flatMap((index) => build.licenses.texts[index] ?? []),
    surfaces: [build.surface],
  };
}

function byName(a: ShippedPackage, b: ShippedPackage): number {
  return a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind);
}

/** Every package the builds ship, once per kind, name and version, in name
 * order. A source that is not a web address is dropped rather than linked. */
export function shippedPackages(builds: readonly SurfaceLicenses[]): ShippedPackage[] {
  const known = new Map<string, ShippedPackage>();
  for (const build of builds) {
    for (const entry of build.licenses.entries) {
      const key = `${entry.kind}:${entry.name}@${entry.version ?? ''}`;
      const seen = known.get(key);
      if (seen === undefined) {
        known.set(key, packageOf(entry, build, key));
      } else if (!seen.surfaces.includes(build.surface)) {
        seen.surfaces.push(build.surface);
      }
    }
  }
  return [...known.values()].sort(byName);
}

/** The packages whose name, version or license holds `query`, ignoring case.
 * A blank query matches every one. */
export function matchingPackages(
  packages: readonly ShippedPackage[],
  query: string,
): readonly ShippedPackage[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return packages;
  }
  return packages.filter((one) =>
    [one.name, one.version ?? '', one.license ?? ''].some((field) =>
      field.toLowerCase().includes(needle),
    ),
  );
}

/** Each kind `packages` holds, Rust crates first, with how many of `matches`
 * are of it. A kind `packages` has none of is left out. */
export function packageKinds(
  packages: readonly ShippedPackage[],
  matches: readonly ShippedPackage[],
): KindCount[] {
  return KIND_ORDER.filter((kind) => packages.some((one) => one.kind === kind)).map((kind) => ({
    kind,
    count: matches.filter((one) => one.kind === kind).length,
  }));
}

/** The packages of `kind`, or every one of them when `kind` is null. */
export function ofKind(
  packages: readonly ShippedPackage[],
  kind: PackageKind | null,
): readonly ShippedPackage[] {
  return kind === null ? packages : packages.filter((one) => one.kind === kind);
}

function registryLink(pkg: ShippedPackage): PackageLink[] {
  const registry = REGISTRY[pkg.kind];
  if (registry === undefined) {
    return [];
  }
  const version = pkg.version === null ? '' : `${VERSION_PATH[registry.kind]}${pkg.version}`;
  return [{ kind: registry.kind, href: encodeURI(`${registry.page}${pkg.name}${version}`) }];
}

function sourceLink(source: string | null): PackageLink[] {
  if (source === null) {
    return [];
  }
  const forge = FORGES.find(([, address]) => address.test(source));
  return [{ kind: forge?.[0] ?? 'source', href: source }];
}

/** The pages a package can be read about on: its version on the npm or
 * crates.io registry, then its source, named after its forge when that is
 * GitHub or GitLab. */
export function packageLinks(pkg: ShippedPackage): PackageLink[] {
  return [...registryLink(pkg), ...sourceLink(pkg.source)];
}

const HEADING = /\blicen[cs]e\b/i;
const HEADING_MAX = 60;

/** The heading a license text opens with, such as `MIT License`, or null when
 * the text opens straight into its terms. */
export function noticeHeading(text: string): string | null {
  const first = text
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (first === undefined || first.length > HEADING_MAX) {
    return null;
  }
  return HEADING.test(first) ? first : null;
}
