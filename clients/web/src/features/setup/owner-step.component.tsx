import { OwnerForm } from '#web/features/setup/owner/owner-form.component';
import { OwnerReady } from '#web/features/setup/owner/owner-ready.component';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The one screen nobody skips: the account that owns the server. Once that
 * account exists, the screen says so and asks nothing. */
export function OwnerStep({
  onBack,
  onCreated,
}: Readonly<{ onBack: () => void; onCreated: () => void }>) {
  const { user } = useAuth();
  if (user) {
    return <OwnerReady owner={user} onBack={onBack} onContinue={onCreated} />;
  }
  return <OwnerForm onBack={onBack} onCreated={onCreated} />;
}
