import type { Params } from './quality-profile';
import { items } from './sonar-properties';
import type { NativeRule } from './sonarjs-rules';

const BORROWED: Record<string, string> = {
  S3863: 'import/no-duplicates',
  S6754: 'kroma/use-state-pair',
  S7761: 'unicorn/prefer-dom-node-dataset',
  S7763: 'kroma/re-export-from',
  S7776: 'unicorn/prefer-set-has',
};

const IGNORES = 'sonar.issue.ignore.multicriteria';

interface Override {
  files: string[];
  rules: Record<string, 'off'>;
}

/** What the mirror is made from: the profile's rules, the scanner's settings, the repository's own ignores. */
export interface MirrorSources {
  active: ReadonlyMap<string, Params>;
  native: readonly NativeRule[];
  props: ReadonlyMap<string, string>;
  ignorePatterns: readonly string[];
}

function ignoredPerFile(
  props: ReadonlyMap<string, string>,
  mirrored: ReadonlyMap<string, string>,
): Override[] {
  const byFile = new Map<string, Record<string, 'off'>>();
  for (const id of items(props.get(IGNORES))) {
    const ruleKey = props.get(`${IGNORES}.${id}.ruleKey`) ?? '';
    const file = props.get(`${IGNORES}.${id}.resourceKey`);
    const rule = mirrored.get(/^(?:type|java)script:(S\d+)$/.exec(ruleKey)?.[1] ?? '');
    if (file && rule) {
      byFile.set(file, { ...byFile.get(file), [rule]: 'off' });
    }
  }
  return [...byFile]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([file, rules]) => ({ files: [file], rules }));
}

function ignored(own: readonly string[], props: ReadonlyMap<string, string>): string[] {
  const excluded = items(props.get('sonar.exclusions')).filter((glob) =>
    /\.(m?[jt]sx?)$|\/\*\*$/.test(glob),
  );
  return [...new Set([...own, ...items(props.get('sonar.test.inclusions')), ...excluded])];
}

/** The rules of `active` another plugin has, by the name that plugin gives them. */
export const borrowedRules = (active: ReadonlyMap<string, Params>): string[] =>
  Object.entries(BORROWED)
    .filter(([key]) => active.has(key))
    .map(([, rule]) => rule);

/** The oxlint config that holds this repository to its Sonar profile. */
export function mirrorConfig({ active, native, props, ignorePatterns }: MirrorSources) {
  const mirrored = new Map([
    ...Object.entries(BORROWED),
    ...native.map(({ key, rule }): [string, string] => [key, rule]),
  ]);
  const rules: [string, unknown][] = [
    ...native.map(({ rule, severity }): [string, unknown] => [rule, severity]),
    ...borrowedRules(active).map((rule): [string, unknown] => [rule, 'error']),
  ];
  return {
    $schema: './node_modules/oxlint/configuration_schema.json',
    plugins: ['import', 'unicorn'],
    categories: { correctness: 'off' },
    jsPlugins: [
      { name: 'sonarjs', specifier: 'eslint-plugin-sonarjs' },
      { name: 'kroma', specifier: './packages/lint-rules/src/index.mjs' },
    ],
    rules: Object.fromEntries([...rules].sort(([a], [b]) => a.localeCompare(b))),
    ignorePatterns: ignored(ignorePatterns, props),
    overrides: ignoredPerFile(props, mirrored),
  };
}
