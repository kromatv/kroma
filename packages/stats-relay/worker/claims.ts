import { z } from 'zod';
import type { AccessConfig } from './access-config';
import { type Refusal, unauthorized } from './verdict';

// Access assertions are minted for minutes, not hours. A generous skew for
// clock drift, and nothing more.
const CLOCK_SKEW_SECS = 60;

/** What an assertion says, once its signature vouches for it. */
export const Claims = z.object({
  aud: z.union([z.string(), z.array(z.string())]),
  iss: z.string().nonempty(),
  exp: z.int(),
  iat: z.int().optional(),
  nbf: z.int().optional(),
  email: z.string().optional(),
});
type Claims = z.infer<typeof Claims>;

function refuseIssue({ aud, iss }: Claims, config: AccessConfig): Refusal | null {
  if (![aud].flat().includes(config.aud)) {
    return unauthorized('assertion is for another application');
  }
  return iss === `https://${config.teamDomain}`
    ? null
    : unauthorized('assertion is from another team');
}

function refuseTime({ exp, nbf }: Claims, nowSecs: number): Refusal | null {
  if (exp + CLOCK_SKEW_SECS < nowSecs) {
    return unauthorized('expired');
  }
  return nbf !== undefined && nbf - CLOCK_SKEW_SECS > nowSecs
    ? unauthorized('not yet valid')
    : null;
}

/** Why these claims open nothing here at `nowMs`, or `null` when they are for this
 * application, from this team, and in time. */
export function refuseClaims(claims: Claims, config: AccessConfig, nowMs: number): Refusal | null {
  return refuseIssue(claims, config) ?? refuseTime(claims, Math.floor(nowMs / 1000));
}
