export interface AccessConfig {
  /** `<team>.cloudflareaccess.com`, without a scheme. */
  teamDomain: string;
  /** The Access application's AUD tag. */
  aud: string;
  /** Lowercased emails allowed through. Empty means nobody, never everybody. */
  emails: string[];
}

/** The three Access settings as the Worker's bindings carry them. */
export interface AccessEnv {
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ADMIN_EMAILS?: string;
}

const emailsIn = (list: string) =>
  list
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

/** Reads the three Access settings, or `null` when the route must stay shut. */
export function configFrom({
  ACCESS_TEAM_DOMAIN = '',
  ACCESS_AUD = '',
  ADMIN_EMAILS = '',
}: AccessEnv): AccessConfig | null {
  const teamDomain = ACCESS_TEAM_DOMAIN.trim();
  const aud = ACCESS_AUD.trim();
  const emails = emailsIn(ADMIN_EMAILS);
  return teamDomain && aud && emails.length > 0 ? { teamDomain, aud, emails } : null;
}
