/** `kroma-0.1.25-3439372-x86_64.spk` -> `0.1.25-3439372`. Prefix-agnostic so
 * pre-rebrand `luma-*.spk` releases still parse their version. */
export function versionFromSpkName(name: string): string {
  const m = /^[a-z]+-(.+)-[a-z0-9_]+\.spk$/.exec(name);
  return m?.[1] ?? name.replace(/\.spk$/, '');
}

// The build is the FIRST dashed segment, not everything after the first dash: a
// a canary carries two (`1.2.3-canary-20260811`) and DSM shows the first.
const splitBuild = (raw: string): [string, string | undefined] => {
  const cut = raw.indexOf('-');
  if (cut < 0) {
    return [raw, undefined];
  }
  const rest = raw.slice(cut + 1);
  const next = rest.indexOf('-');
  return [raw.slice(0, cut), next < 0 ? rest : rest.slice(0, next)];
};

/** The version string DSM's Package Center advertises. build.sh stamps
 *  `X.Y.Z.BUILD`, the build in a 4th feature segment, and this hands that back
 *  UNCHANGED: rewriting it is what broke the Update button, because DSM compares
 *  the dotted feature version and an installed `0.1.38.3480473` outranks every
 *  `0.1.38-*` a rewrite could offer. One shape, INFO to catalog.
 *
 *  The only thing normalised is the older doubly-stamped `X.Y.Z.BUILD-BUILD`,
 *  whose suffix repeats the 4th segment and carries no extra ordering. */
export function dsmVersion(raw: string): string {
  const [feat, suffix] = splitBuild(raw);
  // A build already inside the feature version needs no suffix beside it.
  if (feat.split('.').length > 3) {
    return feat;
  }
  return suffix ? `${feat}-${suffix}` : feat;
}

const numberOf = (part: string): number => Number.parseInt(part, 10) || 0;

const parse = (v: string) => {
  const [feat, build = ''] = splitBuild(v);
  return { seg: feat.split('.').map(numberOf), build: numberOf(build) };
};

/** DSM's version ordering: the dotted feature version numerically, segment by
 * segment, then the -build suffix. */
export function cmpDsmVersion(a: string, b: string): number {
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < Math.max(pa.seg.length, pb.seg.length); i++) {
    const d = (pa.seg[i] ?? 0) - (pb.seg[i] ?? 0);
    if (d !== 0) {
      return d;
    }
  }
  return pa.build - pb.build;
}
