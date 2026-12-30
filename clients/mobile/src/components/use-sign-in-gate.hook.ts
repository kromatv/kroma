import type { KromaClient } from '@kromatv/client';
import { askForKidsProfile, kidsDoor } from '@kromatv/core';
import { useT } from '#mobile/lib/i18n';
import type { AuthSession } from '#mobile/lib/session';
import type { MobileAccount } from '#mobile/lib/storage';
import type { GateTile } from './profile-gate.component';
import { keyOf, useBiometricLockedKeys, useServerRoster } from './sign-in-hooks';
import { asRosterSays, strangersIn } from './sign-in-servers';
import { useGateTiles } from './use-gate-tiles.hook';
import { useLinkedProfile } from './use-linked-profile.hook';
import type { SignInForm } from './use-sign-in-form.hook';
import type { SignInServers } from './use-sign-in-servers.hook';

export interface SignInGateDeps {
  session: Pick<AuthSession, 'accounts' | 'removed' | 'removeProfile' | 'serverUrl' | 'servers'>;
  form: Pick<SignInForm, 'busy' | 'phase' | 'setError' | 'setPhase'>;
  servers: Pick<SignInServers, 'online' | 'captionOf'>;
  clientFor: (url: string) => KromaClient;
  enter: (account: MobileAccount) => void;
  enterApp: () => void;
}

/** What the profile gate offers. `addKids` is undefined on a phone where no
 *  profile may make one. */
export interface SignInGate {
  tiles: GateTile[];
  addKids: (() => void) | undefined;
  removeProfile: AuthSession['removeProfile'];
}

export function useSignInGate(deps: SignInGateDeps): SignInGate {
  const t = useT();
  const { session, form, servers, clientFor, enterApp } = deps;
  const { accounts, removed, removeProfile, serverUrl } = session;
  const lockedKeys = useBiometricLockedKeys(accounts);
  const roster = useServerRoster(serverUrl);
  const asListed = (account: MobileAccount) => asRosterSays(account, roster, serverUrl);
  const enter = (account: MobileAccount) => deps.enter(asListed(account));
  useLinkedProfile(session, form, enter);
  const tiles = useGateTiles({
    accounts,
    roster: strangersIn(roster, session),
    removed,
    serverUrl,
    online: servers.online,
    label: servers.captionOf,
    busy: form.busy,
    locked: (account) => asListed(account).user.hasPin || lockedKeys.has(keyOf(account)),
    clientFor,
    onSaved: enter,
    onRoster: ({ username, avatarUrl }) => form.setPhase({ kind: 'password', username, avatarUrl }),
    onKidsOpened: enterApp,
    onKidsFailed: () => form.setError(t('auth.loginFailed')),
  });
  return { tiles, addKids: addKidsThrough(kidsDoor(accounts), enter), removeProfile };
}

function addKidsThrough(door: MobileAccount | null, enter: SignInGateDeps['enter']) {
  if (!door) {
    return undefined;
  }
  return () => {
    askForKidsProfile(door.user.id);
    enter(door);
  };
}
