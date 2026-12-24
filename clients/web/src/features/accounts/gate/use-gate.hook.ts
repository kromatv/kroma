import { apiErrorText } from '@kromatv/client';
import type { AuthConfig } from '@kromatv/client/accounts';
import { dropKidsProfileAsk, kidsDoor } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { entryMode, type GateMode } from '#web/features/accounts/gate/gate-mode';
import { useGateSignIn } from '#web/features/accounts/gate/use-gate-sign-in.hook';
import { useListedProfiles } from '#web/features/accounts/gate/use-listed-profiles.hook';
import { pickerTiles } from '#web/features/accounts/picker-tiles';
import type { ProfileChoice } from '#web/features/accounts/profile-picker.component';
import { useAttempt } from '#web/features/accounts/use-attempt.hook';
import { useProfilePick } from '#web/features/accounts/use-profile-pick.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

function useGateMode(config: AuthConfig) {
  const { accounts } = useAuth();
  const [mode, setMode] = useState(() => entryMode(config, accounts));
  const [seenAccounts, setSeenAccounts] = useState(accounts);
  if (seenAccounts !== accounts) {
    setSeenAccounts(accounts);
    if (!config.publicUserList) {
      setMode(entryMode(config, accounts));
    }
  }
  return { mode, setMode };
}

function usePicker(config: AuthConfig, onStep: (step: GateMode) => void) {
  const t = useT();
  const { accounts } = useAuth();
  const profiles = useListedProfiles(config);
  const { kids, pick, addKids } = useProfilePick(onStep);
  const { error, clear, run } = useAttempt();
  const door = kidsDoor(accounts);
  const attempt = (action: () => Promise<void>) =>
    run(action, (reason) => {
      dropKidsProfileAsk();
      return apiErrorText(reason, t('error.serverBody'));
    });
  return {
    tiles: pickerTiles({ accounts, profiles, kids: kids.profiles }),
    error,
    clear,
    pick: (tile: ProfileChoice) => attempt(() => pick(tile)),
    addKids: door ? () => void attempt(() => addKids(door)) : undefined,
  };
}

/** The sign-in gate of a server: what it shows, and how each step leads to the
 * next. Moving on drops the last error. */
export function useGate(config: AuthConfig, onPasskeyFailed: (reason: unknown) => void) {
  const { mode, setMode } = useGateMode(config);
  const signIn = useGateSignIn(onPasskeyFailed);
  const picker = usePicker(config, setMode);
  const show = (next: GateMode) => {
    signIn.clear();
    picker.clear();
    setMode(next);
  };
  return {
    mode,
    signIn,
    picker,
    pick: (tile: ProfileChoice) => {
      signIn.clear();
      void picker.pick(tile);
    },
    backToPick: () => {
      dropKidsProfileAsk();
      show({ kind: 'pick' });
    },
    askWho: () => show({ kind: 'login', user: null }),
    askForReset: (identifier: string) => {
      signIn.reset.startOver();
      show({ kind: 'forgot', identifier });
    },
    show,
  };
}
