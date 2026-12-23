import type { Args } from './derive';
import type { Story } from './story';

const MAX_LINE = 72;
const UNWRITTEN = new Set<unknown>([undefined, null, '', false]);

// A JSX attribute is not a JavaScript string literal: a backslash escapes
// nothing in it, so a quote is written as an entity.
function quoted(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return `"${text.replaceAll('"', '&quot;')}"`;
}

function attribute(key: string, value: unknown): string {
  if (value === true) {
    return key;
  }
  return typeof value === 'number' ? `${key}={${value}}` : `${key}=${quoted(value)}`;
}

/** The call site the current controls describe, as code a reader can paste,
 * broken one prop per line once it stops fitting on one. */
function snippet(story: Story, args: Args): string {
  const name = story.name.replace(/[^A-Za-z0-9]/g, '');
  const props = story.controls
    .filter(({ key }) => !UNWRITTEN.has(args[key]))
    .map(({ key }) => attribute(key, args[key]));
  const flat = [`<${name}`, ...props, '/>'].join(' ');
  return flat.length > MAX_LINE ? `<${name}\n  ${props.join('\n  ')}\n/>` : flat;
}

export { snippet };
