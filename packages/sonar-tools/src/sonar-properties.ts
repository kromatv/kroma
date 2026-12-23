/** A comma-separated value as its items. */
export function items(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Every key of a properties file, a value continued over several lines joined in one. */
export function properties(text: string): Map<string, string> {
  const joined = text.replaceAll(/\\\r?\n\s*/g, '');
  const values = new Map<string, string>();
  for (const line of joined.split(/\r?\n/)) {
    if (/^\s*(#|$)/.test(line)) {
      continue;
    }
    const at = line.indexOf('=');
    if (at > 0) {
      values.set(line.slice(0, at).trim(), line.slice(at + 1).trim());
    }
  }
  return values;
}

/** The items of one list, read past the comments that sit between its lines. */
export function patternsOf(text: string, key: string): string[] {
  const body = text
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n')
    .replaceAll('\\\n', '');
  const escaped = key.replaceAll('.', String.raw`\.`);
  return items(new RegExp(`^${escaped}=(.*)$`, 'm').exec(body)?.[1]);
}
