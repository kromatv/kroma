import type { Place, Thing } from './phone';

const NODE = /<[\w.$]+ ([^>]*?)\/?>/g;
const ENTITIES: ReadonlyMap<string, string> = new Map([
  ['&amp;', '&'],
  ['&lt;', '<'],
  ['&gt;', '>'],
  ['&quot;', '"'],
  ['&apos;', "'"],
]);

function attribute(node: string, name: string): string {
  const [, value = ''] = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(node) ?? [];
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&\w+;/g, (entity) => ENTITIES.get(entity) ?? entity);
}

function placeOf(node: string): Place {
  const [left = 0, top = 0, right = 0, bottom = 0] = (
    attribute(node, 'bounds').match(/-?\d+/g) ?? []
  ).map(Number);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** What the app called `app` shows, from the XML the driver of Android writes for a whole screen. */
export function thingsIn(source: string, app: string): Thing[] {
  return [...source.matchAll(NODE)].flatMap(([, node = '']) => {
    if (attribute(node, 'package') !== app) {
      return [];
    }
    const names = ['text', 'content-desc', 'hint'].map((name) => attribute(node, name));
    return [...new Set(names)].flatMap((name) =>
      name === '' ? [] : [{ name, place: placeOf(node) }],
    );
  });
}
