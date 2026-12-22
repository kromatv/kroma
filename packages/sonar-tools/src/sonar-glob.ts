const SPECIAL = /[.+^${}()|[\]\\]/g;

const WILDCARDS = [
  ['**/', '(?:.*/)?'],
  ['**', '.*'],
  ['*', '[^/]*'],
  ['?', '[^/]'],
] as const;

/** An Ant-style Sonar glob as a regex: `**` spans directories, `*` stays in one segment. */
export function sonarGlob(glob: string): RegExp {
  let out = '';
  let rest = glob;
  while (rest) {
    const [mark, piece] = WILDCARDS.find(([wildcard]) => rest.startsWith(wildcard)) ?? [
      rest.slice(0, 1),
      rest.slice(0, 1).replace(SPECIAL, String.raw`\$&`),
    ];
    out += piece;
    rest = rest.slice(mark.length);
  }
  return new RegExp(`^${out}$`);
}
