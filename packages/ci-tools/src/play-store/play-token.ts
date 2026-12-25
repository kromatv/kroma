import { z } from 'zod';
import { type Fetch, jsonCall } from '../json-call';
import { signedJwt } from '../jwt';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const GRANT = 'urn:ietf:params:oauth:grant-type:jwt-bearer';
const LIFETIME_S = 3600;

const Account = z.object({
  client_email: z.string().nonempty(),
  private_key: z.string().nonempty(),
});

const Granted = z.object({ access_token: z.string().nonempty() });

/** The Google service account that releases the app, as its JSON key names its fields. */
export type PlayAccount = z.infer<typeof Account>;

/** The account from `PLAY_SERVICE_ACCOUNT_JSON`, or null when it is unset, as on a fork. */
export function readPlayAccount(env: NodeJS.ProcessEnv = process.env): PlayAccount | null {
  const json = env.PLAY_SERVICE_ACCOUNT_JSON;
  return json ? Account.parse(JSON.parse(json)) : null;
}

/** An access token for the Android Publisher API, valid one hour. */
export async function playToken(
  account: PlayAccount,
  fetcher: Fetch = fetch,
  now = Date.now(),
): Promise<string> {
  const iat = Math.floor(now / 1000);
  const claims = {
    iss: account.client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat,
    exp: iat + LIFETIME_S,
  };
  const assertion = await signedJwt(
    { header: { alg: 'RS256', typ: 'JWT' }, claims },
    account.private_key,
  );
  const body = new URLSearchParams({ grant_type: GRANT, assertion });
  const answer = await jsonCall(fetcher, {
    url: TOKEN_URL,
    init: async () => ({ method: 'POST', body }),
    retryable: (status) => status >= 500,
  });
  if (!answer.ok) {
    throw new Error(`Google gave the service account no token: it answered ${answer.status}`);
  }
  return Granted.parse(answer.body).access_token;
}
