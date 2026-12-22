import type { KromaClient } from '@kromatv/client';
import type { PersonDetail, TmdbCredit } from '@kromatv/client/media';
import { useAnswer } from '#tv/features/catalog/use-answer.hook';

/** What the provider says about a name. `detail` is the profile (biography,
 *  birth, birthplace), null while it loads and whenever the server has
 *  nothing: no loading flag, the header simply grows a paragraph when it
 *  arrives. `credits` is the provider's filmography, null until the server
 *  answers and empty when it could not. */
export interface PersonProfile {
  detail: PersonDetail | null;
  credits: TmdbCredit[] | null;
}

const UNANSWERED: PersonProfile = { detail: null, credits: null };
const REFUSED: PersonProfile = { detail: null, credits: [] };

const readPerson = (client: KromaClient, name: string) => client.media.person(name);

/** The provider profile and filmography behind a name. */
export function usePersonDetail(name: string): PersonProfile {
  const { value, error } = useAnswer(readPerson, name);
  if (error !== null) {
    return REFUSED;
  }
  return value ? { detail: value.person ?? null, credits: value.credits } : UNANSWERED;
}
