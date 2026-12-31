import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { z } from 'zod';
import { run } from '../run';

const WIDEST = '1280x1280>';
const Outcome = z.object({
  id: z.string(),
  passed: z.boolean(),
  seconds: z.number(),
  tries: z.number(),
  note: z.string().optional(),
  picture: z.string().optional(),
});
const Marks = z.object({ app: z.string(), outcomes: z.array(Outcome) });

type Mark = Omit<z.infer<typeof Outcome>, 'id'>;

/** What one app did with the list, each picture by its address beside the page. */
export interface AppMarks {
  readonly key: string;
  readonly name: string;
  readonly marks: Readonly<Record<string, Mark>>;
}

function lighter(picture: string, out: string, key: string): string {
  const address = `pictures/${key}/${basename(picture, '.png')}.webp`;
  mkdirSync(join(out, 'pictures', key), { recursive: true });
  run('convert', [picture, '-resize', WIDEST, '-quality', '72', join(out, address)]);
  return address;
}

function appIn(file: string, out: string): AppMarks {
  const { app, outcomes } = Marks.parse(JSON.parse(readFileSync(file, 'utf8')));
  const folder = dirname(file);
  const key = basename(folder);
  const marks = outcomes.map(({ id, picture, ...mark }) => [
    id,
    {
      ...mark,
      picture: picture === undefined ? undefined : lighter(join(folder, picture), out, key),
    },
  ]);
  return { key, name: app, marks: Object.fromEntries(marks) };
}

/** Reads the marks of every app under `from`, however deep, and puts lighter pictures in `out`. */
export function gather(from: string, out: string): AppMarks[] {
  return readdirSync(from, { recursive: true, encoding: 'utf8' })
    .filter((name) => basename(name) === 'marks.json')
    .map((name) => appIn(join(from, name), out));
}
