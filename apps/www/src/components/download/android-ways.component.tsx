import { AppFile, OtherFile } from '#site/components/download/app-file.component';
import { useDownloadChannel } from '#site/components/download/channel';
import { join } from '#site/components/download/links.component';
import { MainAction } from '#site/components/download/main-action.component';
import { L } from '#site/components/localized-link';
import { textLink } from '#site/components/text-link';
import type { TargetId } from '#site/lib/release-targets';
import { m } from '#site/paraglide/messages';

export interface AndroidWaysProps {
  target: Extract<TargetId, 'android' | 'androidtv'>;
  name: string;
}

function OnGooglePlay({ target }: Readonly<Pick<AndroidWaysProps, 'target'>>) {
  return (
    <>
      <MainAction
        href={join.playGroup}
        kind="page"
        label={m.android_beta_join_group()}
        note="Google Play"
      />
      <p className="text-sm">
        <L to="/beta/android" className={textLink}>
          {m.android_beta_action()}
        </L>
      </p>
      <OtherFile target={target} label={m.download_android_file()} />
    </>
  );
}

/** Google Play for the stable channel, which is a closed test there, and the file for the canary. */
export function AndroidWays({ target, name }: Readonly<AndroidWaysProps>) {
  const { channel } = useDownloadChannel();
  if (channel === 'stable') {
    return <OnGooglePlay target={target} />;
  }
  return (
    <>
      <AppFile target={target} label={m.download_for_chip({ chip: name })} />
      <p className="text-sm leading-relaxed text-muted">{m.download_android_file_note()}</p>
    </>
  );
}
