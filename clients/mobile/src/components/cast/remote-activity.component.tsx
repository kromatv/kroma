import { type ActivityStore, activities } from '@kromatv/widgets/activities';
import { useRemoteAimed, useRemoteLeft, useRemoteTold } from './remote-activity.hook';

function Followed({ store }: Readonly<{ store: ActivityStore }>): null {
  useRemoteAimed();
  useRemoteTold(store);
  useRemoteLeft(store);
  return null;
}

/** Keeps a remote for the TV this phone drives in the Dynamic Island and on the
 *  Lock Screen of an iPhone. Draws nothing. */
export function RemoteActivity() {
  return activities ? <Followed store={activities} /> : null;
}
