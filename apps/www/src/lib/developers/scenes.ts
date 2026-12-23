import { exampleCode, exampleFile } from '#site/lib/developers/example';
import type { ExamplePath } from '#site/lib/developers/example-files';
import type { Excerpt } from '#site/lib/developers/excerpt';
import type { Call, View } from '#site/lib/developers/playground';

export interface Source extends Excerpt {
  path: ExamplePath;
  /** What the lines that matter hold. */
  marks?: readonly string[];
}

/** The part of an example file that starts at `anchor`, or all of it. */
export function sourceOf(path: ExamplePath, anchor?: string, marks?: readonly string[]): Source {
  const code = anchor ? exampleCode(path, anchor) : exampleFile(path);
  return { code: code.code, lines: code.lines, path, marks };
}

const PAGE_RUNS: Record<Call['method'], string> = {
  GET: 'useList()',
  DELETE: 'remove.run',
  POST: 'pick.run',
};

const SOURCES: Record<View, (last?: Call) => Source[]> = {
  menu: () => [
    sourceOf('server/src/kept.rs', 'pub async fn keep', ['let row', 'execute(sql, row)', 'Ok(']),
    sourceOf('module.json', '"title.actions"'),
  ],
  page: (last) => [
    sourceOf('ui/src/TonightPage.tsx', 'export default function', last && [PAGE_RUNS[last.method]]),
    sourceOf('server/src/kept.rs', 'pub async fn list'),
  ],
  row: () => [sourceOf('server/src/row.rs', undefined, ['shorter_than(&ctx', 'all(sql'])],
  settings: () => [
    sourceOf('module.json', '"config"'),
    sourceOf('server/src/settings.rs', undefined),
  ],
  notice: () => [
    sourceOf('server/src/evening.rs', 'pub async fn pick_with', ['kept.first()', 'ctx.notify']),
    sourceOf('module.json', '"notifications"'),
  ],
};

/** The code behind what the reader looks at, its lines marked by the last call. */
export function sourcesOf(view: View, last?: Call): Source[] {
  return SOURCES[view](last);
}
