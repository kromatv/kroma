import { useEffect, useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import {
  isBiometricOn,
  type LockedProfile,
  PIN_LENGTH,
  stopBiometrics,
} from '#mobile/lib/profile-lock';
import { useClient, useSession } from '#mobile/lib/session';
import { type LockDeps, lockByFace, spendPin } from './lock-commands';
import { LOCK_MENU, type LockView, type NextView } from './lock-view';
import { type PinStep, type PinTurn, turnAfter } from './pin-steps';

/** The profile lock page: what it shows and what its controls do. */
export interface ProfileLock extends LockView {
  busy: boolean;
  biometric: boolean;
  begin: (step: PinStep) => void;
  cancel: () => void;
  type: (pin: string) => void;
  toggleBiometric: () => void;
}

function useBiometricChoice({ serverUrl, userId, hasPin }: LockedProfile) {
  const [biometric, setBiometric] = useState(false);
  useEffect(() => {
    void isBiometricOn({ serverUrl, userId, hasPin }).then(setBiometric);
  }, [serverUrl, userId, hasPin]);
  return { biometric, setBiometric };
}

function useLockView() {
  const [view, setView] = useState(LOCK_MENU);
  const [busy, setBusy] = useState(false);
  const follow = async (next: Promise<NextView>) => {
    setBusy(true);
    try {
      setView(await next);
    } finally {
      setBusy(false);
    }
  };
  return { view, setView, busy, follow };
}

type LockPage = ReturnType<typeof useLockView>;

function takeCode({ setView, follow }: LockPage, deps: LockDeps, turn: PinTurn): void {
  if (turn.kind === 'ask') {
    const error = turn.mismatch ? deps.t('account.pinMismatch') : null;
    setView({ ...LOCK_MENU, step: turn.step, error });
  } else {
    void follow(spendPin(deps, turn));
  }
}

function switchBiometric({ setView, follow }: LockPage, deps: LockDeps): void {
  const { profile, biometric, setBiometric } = deps;
  if (biometric) {
    setBiometric(false);
    void stopBiometrics(profile);
  } else if (profile.hasPin) {
    setView({ ...LOCK_MENU, step: { kind: 'current', goal: 'unlock' } });
  } else {
    setView(LOCK_MENU);
    void follow(lockByFace(deps));
  }
}

export function useProfileLock(profile: LockedProfile): ProfileLock {
  const t = useT();
  const { accounts } = useClient();
  const { setUser } = useSession();
  const choice = useBiometricChoice(profile);
  const page = useLockView();
  const { view, setView, busy } = page;
  const deps: LockDeps = { profile, accounts, t, setUser, ...choice };
  return {
    ...view,
    busy,
    biometric: choice.biometric,
    begin: (step) => setView({ ...LOCK_MENU, step }),
    cancel: () => setView(LOCK_MENU),
    type: (pin) => {
      setView((shown) => ({ ...shown, pin }));
      if (view.step && pin.length === PIN_LENGTH) {
        takeCode(page, deps, turnAfter(view.step, pin));
      }
    },
    toggleBiometric: () => switchBiometric(page, deps),
  };
}
