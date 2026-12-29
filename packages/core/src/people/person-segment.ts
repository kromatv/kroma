import { slugify } from '../catalog/slug';

/** The URL segment one person is reached by: the provider's id when their
 * credit kept one, the folded name when it did not. Every credit stored before
 * the id was kept has none, which is why a person URL is not always a number. */
export function personSegment(person: Readonly<{ name: string; tmdbId?: number | null }>): string {
  return person.tmdbId == null ? slugify(person.name) : String(person.tmdbId);
}
