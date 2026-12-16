import { formatRuntime } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';

const MINUTE_MS = 60_000;

/** What stands between two facts of a title page's meta line. */
export const FACT_SEPARATOR = ' · ';

type Fact = string | number | null | undefined;

const present = (fact: Fact): fact is string | number =>
  fact !== null && fact !== undefined && fact !== '' && fact !== 0;

/** The facts of a title page's meta line on one line, each one the catalogue
 *  has no value for left out. */
export function heroFacts(facts: readonly Fact[]): string {
  return facts.filter(present).map(String).join(FACT_SEPARATOR);
}

/** A film's length in words: its file's when the file runs at least a minute,
 *  else the provider's runtime, and empty when neither knows one. */
export function heroRuntime(
  t: Translate,
  durationMs: number | null | undefined,
  runtimeMinutes: number | null | undefined,
): string {
  const fileMs = durationMs ?? 0;
  return formatRuntime(t, fileMs >= MINUTE_MS ? fileMs : (runtimeMinutes ?? 0) * MINUTE_MS);
}
