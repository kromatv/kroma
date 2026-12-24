const PROVIDER_ID = /^\d+$/;

/** The name to show for a person: the provider's, then the one the catalogue
 *  credits. A credit that is only a provider id is no name: it is how a person
 *  nothing in the library credits is reached, so it is `null` here. */
export function personName(provided: string | undefined, credited: string): string | null {
  if (provided !== undefined) {
    return provided;
  }
  return PROVIDER_ID.test(credited) ? null : credited;
}
