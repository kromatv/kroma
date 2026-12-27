import { type Theme, useTheme } from '@kromatv/ui/kit';
import { useSession } from './session';
import { MOBILE, mobileTheme } from './theme';

/** The theme every page stands on: the signed-in profile's, dark over the
 *  sign-in's artwork. It never follows the page shown, since a new theme draws
 *  every page again and iOS then leaves a player that is opening hidden. A page
 *  with a ground of its own, like the player, states it around itself. */
export function useAppTheme(): Theme {
  const { status, user } = useSession();
  const ground = useTheme();
  return status === 'signedIn' ? mobileTheme(ground, user) : MOBILE;
}
