import buildInfo from 'virtual:build-info';
import { DirectRouteLine } from '#web/app/direct-route-line.component';
import { VersionStamp } from '#web/app/version-stamp.component';
import { clientStamp } from '#web/shared/lib/device/version-stamp';

const CLIENT = clientStamp(buildInfo);

/** The build the sidebar is running and the server behind it, and the direct
 *  route when one is in use. */
export function SidebarVersion() {
  return (
    <>
      <VersionStamp client={CLIENT} />
      <DirectRouteLine />
    </>
  );
}
