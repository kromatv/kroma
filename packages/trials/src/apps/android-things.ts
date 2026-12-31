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

function screenOf(source: string): Thing[] {
  const [whole] = /<hierarchy [^>]*>/.exec(source) ?? [];
  const [width, height] = ['width', 'height'].map((side) => Number(attribute(whole ?? '', side)));
  return width && height ? [{ name: 'KROMA', place: { x: 0, y: 0, width, height } }] : [];
}

/** How many letters the field being written in holds, when there is one. */
export function lettersHeld(source: string): number | undefined {
  const nodes = [...source.matchAll(NODE)].map(([, node = '']) => node);
  const field = nodes.find(
    (node) =>
      attribute(node, 'focused') === 'true' && attribute(node, 'class').endsWith('EditText'),
  );
  return field === undefined ? undefined : attribute(field, 'text').length;
}

/** The whole screen, then what the app called `app` shows, from the XML the driver of Android writes for a whole screen. */
export function thingsIn(source: string, app: string): Thing[] {
  const shown = [...source.matchAll(NODE)].flatMap(([, node = '']) => {
    if (attribute(node, 'package') !== app) {
      return [];
    }
    const names = ['text', 'content-desc', 'hint'].map((name) => attribute(node, name));
    return [...new Set(names)].flatMap((name) =>
      name === '' ? [] : [{ name, place: placeOf(node) }],
    );
  });
  return [...screenOf(source), ...shown];
}
