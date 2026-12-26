import { Welcome } from '@kromatv/app';
import { useNavigate } from '@tanstack/react-router';
import { PublicScreen } from '#web/features/accounts/public-screen.component';
import { pickFile } from '#web/shared/lib/device/pick-file';
import { useAuth } from '#web/shared/lib/providers/auth';

const pickPhoto = () => pickFile('image/*');

/** Where a person lands the first time they come in with an account made for
 *  them, on their way to `next`. */
export function WelcomePage({ next = '/' }: Readonly<{ next?: string }>) {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  return (
    <PublicScreen>
      {user ? (
        <Welcome
          user={user}
          pickPhoto={pickPhoto}
          onChange={updateUser}
          onDone={() => void navigate({ href: next, replace: true })}
        />
      ) : null}
    </PublicScreen>
  );
}
