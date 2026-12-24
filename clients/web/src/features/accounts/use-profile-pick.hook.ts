import { askForKidsProfile } from '@kromatv/core';
import type { PublicUser, StoredSession } from '@kromatv/client/accounts';
import type { ProfileChoice } from '#web/features/accounts/profile-picker.component';
import { useKidsProfiles } from '#web/features/accounts/use-kids-profiles.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The step the gate shows after a tile is pressed, when it is not done. */
export type PickStep =
  | { kind: 'login'; user: PublicUser | null; expired?: boolean }
  | { kind: 'pin'; account: StoredSession };

type OnStep = (step: PickStep) => void;

function useEnterRemembered(onStep: OnStep) {
  const { activate } = useAuth();
  return async (account: StoredSession) => {
    const entered = await activate(account);
    if (entered.ok) {
      return;
    }
    if (entered.unreachable) {
      throw new Error('no answer');
    }
    onStep(
      entered.needsPin
        ? { kind: 'pin', account }
        : { kind: 'login', user: account.user, expired: true },
    );
  };
}

/** What pressing a picker tile does: open a Kids profile with a member's
 * credential, enter a remembered profile (its PIN first when the server asks
 * for it), or sign one in. `addKids` enters the admin `door` the same way, then
 * opens the Kids profile form (ACCT-135). Both reject when the server does not
 * answer, which says nothing of the access held. */
export function useProfilePick(onStep: OnStep) {
  const { client, accounts, enter } = useAuth();
  const kids = useKidsProfiles(accounts);
  const enterRemembered = useEnterRemembered(onStep);

  const pick = async (tile: ProfileChoice) => {
    if (tile.kids && !tile.remembered && kids.access) {
      enter(await client.accounts.kids.open(kids.access, tile.id));
      return;
    }
    if (tile.remembered) {
      await enterRemembered(tile.remembered);
      return;
    }
    const user = { id: tile.id, username: tile.username, avatarUrl: tile.avatarUrl, hasPin: false };
    onStep({ kind: 'login', user });
  };

  const addKids = async (door: StoredSession) => {
    askForKidsProfile(door.user.id);
    await enterRemembered(door);
  };

  return { kids, pick, addKids };
}
