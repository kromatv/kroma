import { deviceInfo } from '@kromatv/core';
import { appLink } from '@kromatv/site-meta';
import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';

/** Takes a person on a phone or a tablet to the page of this server at `path`
 * in the KROMA app. Nothing on a computer. */
export function OpenInApp({ path }: Readonly<{ path: string }>) {
  const t = useT();
  if (deviceInfo(navigator.userAgent, '').kind !== 'mobile') {
    return null;
  }
  const label = t('auth.openInApp');
  return (
    <Button variant="ghost" size="sm" icon="device-mobile" label={label} asChild>
      <a href={appLink(`${window.location.origin}${path}`)} aria-label={label} />
    </Button>
  );
}
