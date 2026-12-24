import type { PreviewSection, PreviewTile } from '@kromatv/react-native-tv/tizen/preview-json';
import { z } from 'zod';

const MAX_TILES = 40;
const MAX_CONTINUE_TILES = 20;

const titleSchema = z.object({
  id: z.string().nonempty(),
  title: z.string(),
  subtitle: z.string().optional(),
  imageUrl: z.string().optional(),
});

const continueSchema = z.array(
  titleSchema.extend({ kind: z.string(), showId: z.string().optional() }),
);

const channelsSchema = z.array(z.object({ title: z.string(), items: z.array(titleSchema) }));

type Title = z.infer<typeof titleSchema>;
type Resumed = z.infer<typeof continueSchema>[number];

function parsed<T>(schema: z.ZodType<T>, json: string): T | null {
  try {
    const result = schema.safeParse(JSON.parse(json));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function link(type: 'item' | 'show', id: string): string {
  return `kroma://${type}/${encodeURIComponent(id)}`;
}

function tile(
  { title, subtitle, imageUrl }: Title,
  { url, playable }: Pick<PreviewTile, 'url' | 'playable'>,
): PreviewTile[] {
  if (!imageUrl || !/^https?:\/\//.test(imageUrl)) {
    return [];
  }
  return [
    {
      ...(title ? { title } : {}),
      ...(subtitle ? { subtitle } : {}),
      image: imageUrl,
      ratio: '16:9',
      url,
      playable,
    },
  ];
}

function resumeTile(item: Resumed): PreviewTile[] {
  const url =
    item.kind === 'episode' && item.showId ? link('show', item.showId) : link('item', item.id);
  return tile(item, { url, playable: true });
}

const newTile = (item: Title): PreviewTile[] =>
  tile(item, { url: link('item', item.id), playable: false });

function firstOfEach(tiles: readonly PreviewTile[]): PreviewTile[] {
  return tiles.filter(({ url }, at) => tiles.findIndex((other) => other.url === url) === at);
}

/** KROMA's launcher rows as Smart Hub sections: "continue watching" first, then
 *  the first home channel (the newest titles), each tile a `kroma://` link the
 *  app already routes, at most Samsung's 40 tiles and never one link twice. */
export function smartHubSections(
  continueJson: string,
  channelsJson: string,
  continueTitle: string,
): PreviewSection[] {
  const resume = firstOfEach(
    (parsed(continueSchema, continueJson) ?? []).flatMap(resumeTile),
  ).slice(0, MAX_CONTINUE_TILES);
  const resumed = new Set(resume.map(({ url }) => url));
  const [newest] = parsed(channelsSchema, channelsJson) ?? [];
  const added = firstOfEach((newest?.items ?? []).flatMap(newTile))
    .filter(({ url }) => !resumed.has(url))
    .slice(0, MAX_TILES - resume.length);
  return [
    { title: continueTitle, tiles: resume },
    { title: newest?.title ?? '', tiles: added },
  ].filter(({ tiles }) => tiles.length > 0);
}
