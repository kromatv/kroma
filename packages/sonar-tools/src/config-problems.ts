import { sonarGlob } from './sonar-glob';
import { patternsOf } from './sonar-properties';

// Meant to match nothing today: trees git does not track, and file types that must never be
// analysed.
const DEFENSIVE = new Set([
  '**/node_modules/**',
  '**/__pycache__/**',
  '**/dist/**',
  '**/build/**',
  '**/target/**',
  '**/generated/**',
  '**/vendor/**',
  '**/*.min.js',
  'data/**',
  'clients/synology/.cache/**',
  '**/*.jpeg',
  '**/*.gif',
  '**/*.mp3',
  '**/*.woff',
  '**/*.otf',
  '**/*.keystore',
  '**/*.p12',
  // Mirrors sonar.test.inclusions, which names both spellings.
  '**/*.spec.ts',
  '**/*.spec.tsx',
  '**/*.config.js',
  // Only Expo's module templates are Java.
  '**/*.java',
]);

const LISTS = ['sonar.exclusions', 'sonar.coverage.exclusions', 'sonar.cpd.exclusions'] as const;

type Hits = ReadonlyMap<string, readonly string[]>;

function matchedBy(pattern: string, files: readonly string[]): string[] {
  const glob = sonarGlob(pattern);
  const matched = files.filter((file) => glob.test(file));
  if (matched.length > 0 || pattern.includes('*')) {
    return matched;
  }
  // A bare directory covers everything beneath it.
  const directory = `${pattern.replace(/\/$/, '')}/`;
  return files.filter((file) => file.startsWith(directory));
}

function deadPatterns(key: string, hits: Hits): string[] {
  return [...hits]
    .filter(([pattern, matched]) => matched.length === 0 && !DEFENSIVE.has(pattern))
    .map(
      ([pattern]) =>
        `${key}: '${pattern}' matches no file, so it silently does nothing. Repoint or delete it.`,
    );
}

function redundantPatterns(key: string, hits: Hits): string[] {
  const live = [...hits].filter(([, matched]) => matched.length > 0);
  return live.flatMap(([pattern, matched]) => {
    const cover = live.find(
      ([other, held]) => other !== pattern && matched.every((file) => held.includes(file)),
    );
    return cover ? [`${key}: '${pattern}' is redundant, fully covered by '${cover[0]}'.`] : [];
  });
}

function suppressionProblem(text: string, id: string, files: readonly string[]): string[] {
  const key = new RegExp(
    String.raw`^sonar\.issue\.ignore\.multicriteria\.${id}\.resourceKey=(.*)$`,
    'm',
  ).exec(text)?.[1];
  if (!key) {
    return [`multicriteria '${id}' is declared but has no resourceKey.`];
  }
  const glob = sonarGlob(key.trim());
  return files.some((file) => glob.test(file))
    ? []
    : [
        `multicriteria '${id}': resourceKey '${key.trim()}' matches no file, so the rule is no longer suppressed.`,
      ];
}

/** Each exclusion and suppression of a sonar-project.properties that stopped doing anything in `files`. */
export function configProblems(text: string, files: readonly string[]): string[] {
  const exclusions = LISTS.flatMap((key) => {
    const hits = new Map(
      patternsOf(text, key).map((pattern) => [pattern, matchedBy(pattern, files)]),
    );
    return deadPatterns(key, hits).concat(redundantPatterns(key, hits));
  });
  const suppressions = patternsOf(text, 'sonar.issue.ignore.multicriteria').flatMap((id) =>
    suppressionProblem(text, id, files),
  );
  return [...exclusions, ...suppressions];
}
