import { useDownloadChannel } from '#site/components/download/channel';
import { join } from '#site/components/download/links.component';
import { MainAction } from '#site/components/download/main-action.component';
import { m } from '#site/paraglide/messages';

/** The invitation to TestFlight of the chosen channel. */
export function AppleWay({ note }: Readonly<{ note: string }>) {
  const { channel } = useDownloadChannel();
  return channel === 'canary' ? (
    <MainAction
      href={join.testflightCanary}
      kind="page"
      label={m.download_join_testflight_canary()}
      note={note}
    />
  ) : (
    <MainAction
      href={join.testflight}
      kind="page"
      label={m.download_join_testflight()}
      note={note}
    />
  );
}
