/** A title as a person reads it: `Dune (2021)`, or `Dune` when its year is
 *  unknown. */
export function titleLine({
  title,
  year,
}: Readonly<{ title: string; year: string | number | null }>): string {
  return year ? `${title} (${year})` : title;
}
