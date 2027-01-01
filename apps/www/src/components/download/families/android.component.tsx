import { site } from '@kromatv/site-meta';
import { useDownloadChannel } from '#site/components/download/channel';
import { DeviceWords } from '#site/components/download/device-words.component';
import { MainAction } from '#site/components/download/main-action.component';
import { PlayTesters } from '#site/components/download/play-testers.component';
import { useGooglePlay } from '#site/components/download/use-google-play.hook';
import { Rich } from '#site/components/rich.component';
import { join } from '#site/lib/store-links';
import { TV_FILES } from '#site/lib/tv-files';
import { m } from '#site/paraglide/messages';

function GooglePlay() {
  return (
    <MainAction
      href={join.playStore}
      kind="page"
      label={m.android_beta_install_play()}
      note="Google Play"
    />
  );
}

function PhoneForEveryone() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Android' })}
      body={m.download_mobile_android_body()}
      steps={[m.download_mobile_android_step_1(), m.download_open_app()]}
      guide="/docs/mobile"
    >
      <GooglePlay />
    </DeviceWords>
  );
}

function PhoneForTesters() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Android' })}
      body={m.android_beta_lead()}
      steps={[
        m.android_beta_mobile_step_1(),
        m.android_beta_mobile_step_2(),
        m.android_beta_mobile_step_3(),
      ]}
      guide="/docs/mobile"
    >
      <PlayTesters />
    </DeviceWords>
  );
}

export function Android() {
  return useGooglePlay() ? <PhoneForEveryone /> : <PhoneForTesters />;
}

const TELEVISIONS = 'Google TV · Android TV · Fire TV · Shield';

/** What to type on a television that has no Google Play: `kroma.tv/tv.apk`. */
function WithoutGooglePlay() {
  const { channel } = useDownloadChannel();
  const address = `${new URL(site.url).host}${TV_FILES[channel]}`;
  return (
    <p className="text-sm leading-relaxed text-muted">
      <Rich>{m.download_tv_android_no_play({ address })}</Rich>
    </p>
  );
}

function TvForEveryone() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Android TV' })}
      body={m.download_tv_android_body()}
      needs={TELEVISIONS}
      steps={[
        m.download_tv_android_step_1(),
        m.download_tv_android_step_2(),
        m.download_open_app(),
      ]}
      guide="/docs/android-tv"
    >
      <GooglePlay />
      <WithoutGooglePlay />
    </DeviceWords>
  );
}

function TvForTesters() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Android TV' })}
      body={m.android_beta_tv_body()}
      needs={TELEVISIONS}
      steps={[m.android_beta_tv_step_1(), m.android_beta_tv_step_2(), m.android_beta_tv_step_3()]}
      guide="/docs/android-tv"
    >
      <PlayTesters />
      <WithoutGooglePlay />
    </DeviceWords>
  );
}

export function AndroidTv() {
  return useGooglePlay() ? <TvForEveryone /> : <TvForTesters />;
}
