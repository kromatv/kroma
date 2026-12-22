export interface AccessConfig {
  /** `<team>.cloudflareaccess.com`, without a scheme. */
  teamDomain: string;
  /** The Access application's AUD tag. */
  aud: string;
  /** Lowercased emails allowed through. Empty means nobody, never everybody. */
  emails: string[];
}

/** The settings a Worker keeps an administrator's page behind Cloudflare Access with: public
 *  facts, none of them a credential. */
export interface AccessSettings {
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ADMIN_EMAILS?: string;
}

/** Reads the three Access settings, or `null` when the page must stay shut. */
export function configFrom(settings: AccessSettings): AccessConfig | null {
  const teamDomain = settings.ACCESS_TEAM_DOMAIN?.trim();
  const aud = settings.ACCESS_AUD?.trim();
  const emails = (settings.ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return teamDomain && aud && emails.length > 0 ? { teamDomain, aud, emails } : null;
}
