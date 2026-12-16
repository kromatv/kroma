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
