export const escaped = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export const unescaped = (text: string): string =>
  text
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');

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

const ATTRIBUTE = /(?<![\w:.-])[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*')/g;

/** The attributes written in an opening tag. */
export function attributesIn(tag: string): Partial<Record<string, string>> {
  return Object.fromEntries(
    [...tag.matchAll(ATTRIBUTE)].map(([attribute]) => {
      const equals = attribute.indexOf('=');
      const quoted = attribute.slice(equals + 1).trim();
      return [attribute.slice(0, equals).trim(), unescaped(quoted.slice(1, -1))];
    }),
  );
}
