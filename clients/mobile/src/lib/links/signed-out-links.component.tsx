import { useSegments } from 'expo-router';
import { useSession } from '#mobile/lib/session';
import { FollowLinks } from './follow-links.component';

/** Follows the links the system opens the app for while nobody is signed in.
 *  Behind the sign-in, the app's own layout follows them. */
export function SignedOutLinks() {
  const { status } = useSession();
  const segments: string[] = useSegments();
  const settled = status === 'signedOut' && segments.length > 0;
  return settled ? <FollowLinks signedInTo={null} /> : null;
}
