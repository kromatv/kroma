import { KromaApiError } from '@kromatv/client';
import { apiErrorText, type ModuleTranslate } from '@kromatv/module-sdk';
import { MullvadRefusal, RouterFull } from './schemas';

export const REFUSAL_KEY = {
  accountNeeded: 'vpn.mullvadAccountNeeded',
  invalidAccount: 'vpn.mullvadInvalidAccount',
  maxDevices: 'vpn.mullvadMaxDevices',
  noRelay: 'vpn.mullvadNoRelay',
  throttled: 'vpn.mullvadThrottled',
  unavailable: 'vpn.mullvadUnavailable',
} as const satisfies Record<MullvadRefusal['code'], string>;

const ROUTER_REFUSAL_KEY = { ...REFUSAL_KEY, noRelay: 'vpn.mullvadNoOtherRelay' } as const;

function bodyOf(cause: unknown): unknown {
  return cause instanceof KromaApiError ? cause.body : null;
}

/** Why Mullvad turned a call down, or null when the call failed another way. */
export function refusalOf(cause: unknown): MullvadRefusal | null {
  return MullvadRefusal.safeParse(bodyOf(cause)).data ?? null;
}

/** What to say when a place could not be kept beside the default tunnel. */
export function routerRefusalText(cause: unknown, t: ModuleTranslate): string {
  const full = RouterFull.safeParse(bodyOf(cause)).data;
  if (full) {
    return t('vpn.routerFull', { count: full.max });
  }
  const refusal = refusalOf(cause);
  return refusal
    ? t(ROUTER_REFUSAL_KEY[refusal.code])
    : apiErrorText(cause, t('vpn.mullvadUnavailable'));
}
