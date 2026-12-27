import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import { useAuth } from '#web/shared/lib/providers/auth';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** Off a page a person reaches without a session: into the app once they are
 * signed in, to the sign-in page until then. */
export function WayOut({ signedIn }: Readonly<{ signedIn: boolean }>) {
  const t = useT();
  return (
    <Button
      variant="ghost"
      size="sm"
      label={signedIn ? t('sso.continue') : t('sso.backToSignIn')}
      asChild
    >
      <RouteLink to={signedIn ? '/' : '/login'} replace />
    </Button>
  );
}

/** {@link WayOut} for whoever this browser is signed in as. */
export function PublicWayOut() {
  return <WayOut signedIn={useAuth().user !== null} />;
}
