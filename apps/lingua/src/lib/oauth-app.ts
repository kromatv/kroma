const NAME_LIMIT = 34;

/** Where GitHub creates an OAuth App under the account of whoever opens it. */
export const NEW_OAUTH_APP_URL = 'https://github.com/settings/applications/new';

/** What to fill in on GitHub to create the OAuth App of the Lingua at `origin`; the name is cut at the length GitHub takes. */
export function oauthAppOf(origin: string): { name: string; homepage: string; callback: string } {
  return {
    name: `Lingua ${new URL(origin).host}`.slice(0, NAME_LIMIT),
    homepage: origin,
    callback: `${origin}/auth/callback`,
  };
}
