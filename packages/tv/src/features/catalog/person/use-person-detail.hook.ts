import type { PersonDetail, TmdbCredit } from '@kromatv/client/media';
import { useEffect, useState } from 'react';
import { useClient } from '#tv/shared/navigation/router';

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

/** The provider profile and filmography behind a name. */
export function usePersonDetail(name: string): PersonProfile {
  const client = useClient();
  const [settled, setSettled] = useState<{
    client: typeof client;
    name: string;
    profile: PersonProfile;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const settle = (profile: PersonProfile) => {
      if (!cancelled) {
        setSettled({ client, name, profile });
      }
    };
    client.media.person(name).then(
      (res) => settle({ detail: res.person ?? null, credits: res.credits }),
      () => settle(REFUSED),
    );
    return () => {
      cancelled = true;
    };
  }, [client, name]);

  return settled?.client === client && settled.name === name ? settled.profile : UNANSWERED;
}
