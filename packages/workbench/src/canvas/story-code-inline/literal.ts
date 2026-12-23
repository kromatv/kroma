import type { Args } from '../../story/derive';

const isPlain = (value: unknown): value is number | boolean =>
  typeof value === 'number' || typeof value === 'boolean';

/** A value as a JSX attribute writes it, or null when it has no literal. */
function asAttribute(value: unknown): string | null {
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  return isPlain(value) ? `{${value}}` : null;
}

/** A value as the text between two tags, or null when it has no literal. */
function asChild(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }
  return isPlain(value) ? String(value) : null;
}

const UNWRITTEN = new Set<unknown>([undefined, null, '']);

/** A whole bag of args as the attributes a spread of it stands for, or null
 * when one of them has no literal. */
function attributes(args: Args): string | null {
  const written = Object.entries(args)
    .filter(([, value]) => !UNWRITTEN.has(value))
    .map(([key, value]) => {
      const literal = asAttribute(value);
      return value === true ? key : literal && `${key}=${literal}`;
    });
  return written.includes(null) ? null : written.join(' ');
}

export { asAttribute, asChild, attributes };
