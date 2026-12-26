import { OwnPicture } from '@kromatv/app';
import { pickPortrait } from '#mobile/lib/device-files';
import { useSession } from '#mobile/lib/session';

export function ProfilePhoto() {
  const { user, setUser } = useSession();
  return user ? (
    <OwnPicture
      user={user}
      pickPhoto={pickPortrait}
      onChange={(worn) => setUser({ ...user, ...worn })}
    />
  ) : null;
}
