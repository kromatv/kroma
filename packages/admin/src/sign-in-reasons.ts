import type { MessageKey, Translate } from '@kromatv/i18n';

const KNOWN_REASONS = [
  'discovery.address',
  'discovery.unreachable',
  'discovery.noDocument',
  'discovery.unreadable',
  'discovery.issuerMismatch',
  'discovery.endpoint',
  'discovery.noKeys',
  'discovery.algorithm',
  'exchange.unreachable',
  'exchange.invalid_client',
  'exchange.invalid_grant',
  'exchange.noIdToken',
  'token.algorithm',
  'token.audience',
  'token.issuer',
  'token.signature',
  'token.unknownKey',
  'token.expired',
  'token.nonce',
  'provider.access_denied',
  'provider.changed',
] as const;

const REASON_KEYS: ReadonlyMap<string, MessageKey> = new Map(
  KNOWN_REASONS.map((reason): [string, MessageKey] => [reason, `sso.reason.${reason}`]),
);

/** The message key for a failure code the server named, or `null` for one
 * this page has no words for. */
export function reasonKey(reason: string): MessageKey | null {
  return REASON_KEYS.get(reason) ?? null;
}

/** What to tell an admin about the failure `reason`: this page's own words for
 * it, or the code itself inside a general sentence. */
export function reasonText(reason: string, t: Translate): string {
  const key = reasonKey(reason);
  return key ? t(key) : t('sso.reason.other', { reason });
}
