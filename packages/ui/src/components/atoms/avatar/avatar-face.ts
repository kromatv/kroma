import type { ColorValue } from '#ui/core';
import { hashString } from '@kromatv/core';

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #F4B642, #E8743B)',
  'linear-gradient(135deg, #3BC9DB, #3B82F6)',
  'linear-gradient(135deg, #A855F7, #6366F1)',
  'linear-gradient(135deg, #F472B6, #EC4899)',
  'linear-gradient(135deg, #34D399, #10B981)',
] as const;

const AVATAR_GRADIENT = AVATAR_GRADIENTS[0];

const BRIGHT_FILLS: ReadonlySet<string> = new Set(AVATAR_GRADIENTS);

/** The initials' ink on a fill: the accent's dark ink on the kit's own bright
 * palette, where white would not read, and white on any other fill, a dark
 * tint. */
function inkOn(fill: string): ColorValue {
  return BRIGHT_FILLS.has(fill) ? 'accentInk' : 'white/95';
}

/** Stable gradient for a seed (a user id, a person's name), so a profile keeps
 * its colour on every screen and on every device. */
function gradientFor(seed: string): string {
  return AVATAR_GRADIENTS[hashString(seed) % AVATAR_GRADIENTS.length] ?? AVATAR_GRADIENT;
}

/** One or two letters for the fallback: the first and last name's initials, or
 * the first two characters of a single-word name.
 *
 * Splits on punctuation as well as whitespace, because a display name is very
 * often a username: "jean.dupont" and "ada_lovelace" should read JD and AL, not
 * JE and AD. */
function initialsOf(name: string): string {
  const [first, ...others] = name
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (!first) {
    return '?';
  }
  const last = others.at(-1);
  const initials = last ? first.charAt(0) + last.charAt(0) : first.slice(0, 2);
  return initials.toUpperCase();
}

export { AVATAR_GRADIENT, AVATAR_GRADIENTS, gradientFor, initialsOf, inkOn };
