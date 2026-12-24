const TRAILING_COMMA = /,\s*\]/;

const withoutEntries = (line: string, isGone: (entry: string) => boolean): string =>
  line
    .replaceAll(/"[^"]*"\s*,?\s*/g, (entry) => (isGone(entry) ? '' : entry))
    .replace(TRAILING_COMMA, ']');

const turnsOn = (line: string, crate: string): boolean => line.includes(`dep:${crate}`);

const usesFeatureOf = (line: string, crate: string): boolean =>
  line.includes(`"${crate}/`) || line.includes(`"${crate}?/`);

/** A `[features]` line without the `dropped` crates, or null when the feature
 *  goes with them. An entry that turns a dropped crate on (`"dep:x"`) takes the
 *  whole feature; one that turns a feature of it on (`"x/f"`, `"x?/f"`) is one
 *  entry among others and only that entry goes. */
export function featureWithout(line: string, dropped: readonly string[]): string | null {
  if (dropped.some((crate) => turnsOn(line, crate))) {
    return null;
  }
  return dropped.some((crate) => usesFeatureOf(line, crate))
    ? withoutEntries(line, (entry) => dropped.some((crate) => usesFeatureOf(entry, crate)))
    : line;
}

/** The `[features]` table with every dropped feature taken out of the lists
 *  that turned it on, such as `default`, so no list names a feature that is
 *  gone. */
export function withoutDroppedFeatures(lines: string[], dropped: readonly string[]): string[] {
  if (dropped.length === 0) {
    return lines;
  }
  const isGone = (entry: string) => dropped.some((feature) => entry.startsWith(`"${feature}"`));
  let table = '';
  return lines.map((line) => {
    const header = tableOf(line);
    table = header ?? table;
    return table === 'features' && header === null ? withoutEntries(line, isGone) : line;
  });
}

/** The table a `[header]` line opens, or null for any other line. */
export function tableOf(line: string): string | null {
  return /^\[([^\]]+)\]\s*$/.exec(line)?.[1] ?? null;
}

/** The `[lints.rust]` table that lets the sources keep naming a feature that is gone. */
export function lintsForDroppedFeatures(features: readonly string[]): string[] {
  if (features.length === 0) {
    return [];
  }
  const cfgs = features.map((f) => `'cfg(feature, values(${JSON.stringify(f)}))'`);
  return [
    '',
    '[lints.rust]',
    `unexpected_cfgs = { level = "allow", check-cfg = [${cfgs.join(', ')}] }`,
  ];
}
