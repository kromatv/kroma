import type { Break } from './refusals';

const LONGEST = 200;

const short = (text: string): string =>
  text.length > LONGEST ? `${text.slice(0, LONGEST)}...` : text;

interface Cause {
  subject: string;
  says: string;
  names: string[];
}

function causesOf(breaks: readonly Break[]): Cause[] {
  const causes = new Map<string, Cause>();
  for (const { entry, name, about, says } of breaks) {
    const subject = `${entry}: ${about.join(', ')}`;
    const key = `${subject}\n${says}`;
    const cause = causes.get(key) ?? { subject, says, names: [] };
    cause.names.push(name);
    causes.set(key, cause);
  }
  return [...causes.values()];
}

/** The breaks as lines to read, those with one cause on one line. */
export function report(breaks: readonly Break[]): string {
  return causesOf(breaks)
    .map(({ subject, says, names }) =>
      says === 'is gone'
        ? `  ${subject} is gone`
        : `  ${subject} in ${names.join(', ')}\n    ${short(says)}`,
    )
    .join('\n');
}
