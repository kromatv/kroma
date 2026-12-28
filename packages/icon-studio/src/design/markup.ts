const ESCAPED: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

const CHARACTERS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ESCAPED).map(([character, escaped]) => [escaped, character]),
);

export const escaped = (text: string): string =>
  text.replaceAll(/[&<>"]/g, (character) => ESCAPED[character] ?? character);

export const unescaped = (text: string): string =>
  text.replaceAll(/&(?:amp|lt|gt|quot);/g, (entity) => CHARACTERS[entity] ?? entity);

/** A number as SVG takes it, to a thousandth. */
export const short = (value: number): string => String(Number(value.toFixed(3)));

export type Attributes = Readonly<Record<string, string | number>>;

const written = ([name, value]: [string, string | number]) =>
  ` ${name}="${typeof value === 'number' ? short(value) : escaped(value)}"`;

/** One element, closed on itself when it holds nothing. */
export function element(tag: string, attributes: Attributes, inside = ''): string {
  const open = `<${tag}${Object.entries(attributes).map(written).join('')}`;
  return inside === '' ? `${open}/>` : `${open}>${inside}</${tag}>`;
}

const ATTRIBUTE = /(?<![\w:.-])([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** The attributes written in an opening tag. */
export function attributesIn(tag: string): Partial<Record<string, string>> {
  return Object.fromEntries(
    [...tag.matchAll(ATTRIBUTE)].map(([, name = '', double, single]) => [
      name,
      unescaped(double ?? single ?? ''),
    ]),
  );
}
