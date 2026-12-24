import { readFileSync } from 'node:fs';
import { z } from 'zod';

const FACTORY = /Component\(\s*"(outline|filled)",\s*"([^"]+)"/;

const Nodes = z.array(
  z.tuple([
    z.literal('path'),
    z.object({
      d: z.string().startsWith('M'),
      fill: z.string().optional(),
      stroke: z.string().optional(),
      opacity: z.string().optional(),
    }),
  ]),
);

type Path = z.infer<typeof Nodes>[number][1];

const isPlain = (path: Path | undefined) => path !== undefined && Object.keys(path).length === 1;

function inOneStroke(paths: readonly Path[]): Path[] {
  const out: Path[] = [];
  for (const path of paths) {
    const last = out.at(-1);
    if (last && isPlain(last) && isPlain(path)) {
      out.splice(-1, 1, { d: last.d + path.d });
    } else {
      out.push(path);
    }
  }
  return out;
}

function nodesIn(source: string) {
  const written = source.slice(source.indexOf('[['), source.lastIndexOf(']]') + 2);
  return Nodes.safeParse(written.startsWith('[[') ? JSON.parse(written) : null);
}

/**
 * The call that draws one Tabler icon, `outline("check", "M5 12l5 5l10 -10")`,
 * read from the module Tabler ships it in. The strokes of an outline are one
 * path; solid shapes stay apart, since one may cut a hole in another.
 */
export function drawingCall(file: string): string {
  const source = readFileSync(file, 'utf8');
  const [, kind, slug] = FACTORY.exec(source) ?? [];
  const nodes = nodesIn(source);
  if (!kind || !nodes.success) {
    throw new Error(
      `[kroma-ui] ${file} does not read as a Tabler icon. Tabler changed how it writes one: update packages/ui/bundler/drawings.ts.`,
    );
  }
  const paths = nodes.data.map(([, path]) => path);
  const drawn = kind === 'outline' ? inOneStroke(paths) : paths;
  const args = [slug, ...drawn.map((path) => (isPlain(path) ? path.d : path))];
  return `${kind}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`;
}
