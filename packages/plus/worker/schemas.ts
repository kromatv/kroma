import { z } from 'zod';
import { Every } from './billing/offers';
import { LicenceKey } from './licence-key';
import { SoldPlanId } from './plans';

const B64URL = /^[A-Za-z0-9_-]+$/;
const MAX_REPORT_LICENCES = 5000;

/** How far a server's clock may be from ours. */
export const REQUEST_WINDOW_SECS = 5 * 60;

/** How old a relay's report may be: it keeps sending one we never answered. */
export const REPORT_WINDOW_SECS = 7 * 24 * 60 * 60;

/** An Ed25519 public key, base64url: 32 bytes, 43 characters. */
export const PublicKey = z.string().regex(B64URL).length(43);

/** An Ed25519 signature, base64url: 64 bytes, 86 characters. */
export const Signature = z.string().regex(B64URL).length(86);

const RelayName = z.string().regex(/^[a-z0-9-]{1,32}$/);
const seconds = z.number().int().nonnegative();

/** `POST /v1/server`: `payload` is the text the server signed, parsed once the signature holds. */
export const ServerEnvelope = z.object({
  server: PublicKey,
  payload: z.string().max(2048),
  signature: Signature,
});
export type ServerEnvelope = z.infer<typeof ServerEnvelope>;

const asked = { to: z.string().max(255), ts: seconds };

/** What a server asks of the service named in `to`: a pass, the licence a key stands for,
 *  a new key for its licence, to stop using it, which answers a new key as well, to go by a
 *  name its administrator chose or by its own for `null`, to be reached by a domain of theirs
 *  too or no longer for `null`, or the page where they buy a licence, by the year or by the month, or manage the one they pay
 *  for. */
export const ServerRequest = z.discriminatedUnion('act', [
  z.object({ act: z.literal('pass'), ...asked }),
  z.object({ act: z.literal('activate'), ...asked, key: LicenceKey }),
  z.object({ act: z.literal('key'), ...asked }),
  z.object({ act: z.literal('release'), ...asked }),
  z.object({ act: z.literal('name'), ...asked, name: z.string().max(63).nullable() }),
  z.object({ act: z.literal('domain'), ...asked, domain: z.string().max(300).nullable() }),
  z.object({
    act: z.literal('buy'),
    ...asked,
    plan: SoldPlanId,
    every: Every.default('year'),
  }),
  z.object({ act: z.literal('manage'), ...asked }),
]);
export type ServerRequest = z.infer<typeof ServerRequest>;

const LETS_ENCRYPT_ACCOUNT = /^https:\/\/acme-v02\.api\.letsencrypt\.org\/acme\/acct\/\d{1,20}$/;

/** `POST /v1/name`, in the same envelope: the account the server asks its certificate from, and
 *  the host it asks one for, the one its key gives it when it does not say. */
export const NameRequest = z.object({
  ...asked,
  account: z.string().max(255).regex(LETS_ENCRYPT_ACCOUNT),
  host: z.string().max(253).optional(),
});

/** `POST /v1/relay/usage`: the same envelope, from a relay known by its name. */
export const RelayEnvelope = z.object({
  relay: RelayName,
  payload: z.string().max(512 * 1024),
  signature: Signature,
});

/** What a relay carried since its last report. */
export const Report = z.object({
  batch: z.string().regex(B64URL).min(8).max(64),
  ts: seconds,
  usage: z.array(z.object({ lic: z.string().max(64), bytes: seconds })).max(MAX_REPORT_LICENCES),
});
export type Report = z.infer<typeof Report>;

/** Where a relay listens for servers, as `host:port`, the key it signs with, and the addresses
 *  visitors reach it at. */
const Relay = z.object({
  address: z.string().regex(/^[a-z0-9.-]+:\d+$/),
  key: PublicKey,
  ips: z.array(z.union([z.ipv4(), z.ipv6()])).min(1),
});

/** The relays this service answers and sends servers to, by name. */
export const Relays = z
  .record(RelayName, Relay)
  .transform((relays) => new Map(Object.entries(relays)));
export type Relays = z.infer<typeof Relays>;
