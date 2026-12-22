const EURO = 'AD AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MC MT NL PT SI SK SM VA'.split(
  ' ',
);
const CURRENCIES = new Map([
  ...EURO.map((region) => [region, 'eur'] as const),
  ['CH', 'chf'],
  ['LI', 'chf'],
]);

/** Which of the currencies a price is set in its reader pays in, from the languages their device
 *  asks for: the first one when none of the others is theirs. */
export function currencyFor(
  [fallback, ...others]: readonly [string, ...string[]],
  languages: readonly string[],
): string {
  const [region] = languages.flatMap((tag) => new Intl.Locale(tag).region ?? []);
  const theirs = CURRENCIES.get(region ?? '');
  return others.find((currency) => currency === theirs) ?? fallback;
}
