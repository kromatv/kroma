import { z } from 'zod';
import type { Drawing } from '../design/icon-design';

const HOST = 'https://api.iconify.design';
const NATURAL_SIDE = 16;

const Side = z.number().positive().optional();
const Icons = z.object({
  width: Side,
  height: Side,
  icons: z.record(z.string(), z.object({ body: z.string(), width: Side, height: Side })),
});
const Found = z.object({ icons: z.array(z.string()) });
const Names = z.object({
  uncategorized: z.array(z.string()).default([]),
  categories: z.record(z.string(), z.array(z.string())).default({}),
});

export type Fetcher = (url: string) => Promise<Response>;

async function read<T>(fetcher: Fetcher, path: string, shape: z.ZodType<T>): Promise<T> {
  const response = await fetcher(`${HOST}${path}`).catch(() => null);
  if (!response?.ok) {
    throw new Error('api.iconify.design did not answer: only the Tabler icons work offline');
  }
  return shape.parse(await response.json());
}

/** The drawing called `mdi:home`, or `null` when its set has no such icon. */
export async function iconifyDrawing(name: string, fetcher: Fetcher): Promise<Drawing | null> {
  const prefix = name.replace(/:.*/s, '');
  const [, icon = ''] = name.split(':');
  const query = new URLSearchParams({ icons: icon });
  const set = await read(fetcher, `/${encodeURIComponent(prefix)}.json?${query}`, Icons);
  const found = set.icons[icon];
  if (!found) {
    return null;
  }
  const width = found.width ?? set.width ?? NATURAL_SIDE;
  const height = found.height ?? set.height ?? NATURAL_SIDE;
  return { kind: 'drawing', name, body: found.body, box: [0, 0, width, height] };
}

const MOST_FOUND = 200;

/** The names every set together has for `query`. */
export async function searchIconify(query: string, fetcher: Fetcher): Promise<string[]> {
  const asked = new URLSearchParams({ query: query.trim(), limit: String(MOST_FOUND) });
  return (await read(fetcher, `/search?${asked}`, Found)).icons;
}

/** The names of one set's icons. */
export async function iconsOfSet(prefix: string, fetcher: Fetcher): Promise<string[]> {
  const asked = new URLSearchParams({ prefix });
  const { uncategorized, categories } = await read(fetcher, `/collection?${asked}`, Names);
  const names = new Set([...uncategorized, ...Object.values(categories).flat()]);
  return [...names].map((name) => `${prefix}:${name}`);
}

/** Where Iconify serves an icon as a picture, in `ink`. */
export function iconifyPicture(name: string, ink: string): string {
  const path = name.split(':').map(encodeURIComponent).join('/');
  return `${HOST}/${path}.svg?${new URLSearchParams({ color: ink })}`;
}
