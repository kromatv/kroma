import { categoryOf } from '../engine/plural';
import type { Grade } from './mark';
import type { Probe } from './probe';

const SAID: Record<Grade, string | null> = {
  catalog: null,
  fallback: 'fallback locale',
  vars: 'a variable it was not given',
  missing: 'no catalog answers it',
  raw: 'not a key',
  outdated: 'source changed since it was translated',
  unreviewed: 'machine translated, not reviewed',
};

/** What answered a string: the catalog, where it is written, and what is wrong with it. */
export function answeredBy(
  { scope, locale, grade }: Pick<Probe, 'scope' | 'locale' | 'grade'>,
  written: string | undefined,
): string {
  const catalog = locale && `${scope ?? 'core'}@${locale}`;
  return [catalog, written, SAID[grade]].filter(Boolean).join(' · ');
}

/** One line per value the string was rendered with, a count with the plural form it picks. */
export function renderedWith({
  vars,
  locale,
}: Pick<Probe, 'vars' | 'locale'>): Array<{ name: string; line: string }> {
  return Object.entries(vars ?? {}).map(([name, value]) => {
    const given = `${name} = ${value}`;
    const plural = name === 'count' && typeof value === 'number';
    return { name, line: plural ? `${given} → ${categoryOf(locale ?? 'en', value)}` : given };
  });
}

/** The placeholders that were given no value, or null where every one was. */
export function unfilled({ holes }: Pick<Probe, 'holes'>): string | null {
  const named = holes.map((hole) => `{${hole}}`).join(' ');
  return named === '' ? null : `${named} given no value`;
}
