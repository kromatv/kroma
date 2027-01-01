import { site } from '@kromatv/site-meta';
import type { ReactNode } from 'react';
import { AppFile, OtherFile } from '#site/components/download/app-file.component';
import { useDownloadChannel } from '#site/components/download/channel';
import { CodeBlock } from '#site/components/download/code-block.component';
import { DeviceWords } from '#site/components/download/device-words.component';
import { MainAction } from '#site/components/download/main-action.component';
import { useGooglePlay } from '#site/components/download/use-google-play.hook';
import { Rich } from '#site/components/rich.component';
import { isOnGooglePlay } from '#site/lib/baked-stores';
import { join } from '#site/lib/store-links';
import { TV_FILES } from '#site/lib/tv-files';
import { m } from '#site/paraglide/messages';

function Note({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="text-sm leading-relaxed text-muted">{children}</p>;
}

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

function FileNotes() {
  return (
    <>
      {!isOnGooglePlay && (
        <Note>
          <Rich to="/beta/android">{m.download_android_testers()}</Rich>
        </Note>
      )}
      <Note>{m.download_android_file_note()}</Note>
    </>
  );
}

function PhoneFromGooglePlay() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Android' })}
      body={m.download_mobile_android_body()}
      steps={[m.download_mobile_android_step_1(), m.download_open_app()]}
      guide="/docs/mobile"
    >
      <GooglePlay />
      <OtherFile target="android" label={m.download_android_file()} />
      <FileNotes />
    </DeviceWords>
  );
}

function PhoneFromFile() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Android' })}
      body={m.download_mobile_android_file_body()}
      steps={[
        m.download_mobile_android_file_step_1(),
        m.download_mobile_android_file_step_2(),
        m.download_open_app(),
      ]}
      guide="/docs/mobile"
    >
      <AppFile target="android" label={m.download_for_chip({ chip: 'Android' })} />
      <FileNotes />
    </DeviceWords>
  );
}

export function Android() {
  return useGooglePlay() ? <PhoneFromGooglePlay /> : <PhoneFromFile />;
}

const TELEVISIONS = 'Google TV · Android TV · Fire TV · Shield';

/** What to type on the television: `kroma.tv/tv.apk`. */
function useTvAddress() {
  const { channel } = useDownloadChannel();
  return `${new URL(site.url).host}${TV_FILES[channel]}`;
}

function TvFromGooglePlay() {
  const address = useTvAddress();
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
      <Note>
        <Rich>{m.download_tv_android_no_play({ address })}</Rich>
      </Note>
      <FileNotes />
    </DeviceWords>
  );
}

function TvFromFile() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Android TV' })}
      body={m.download_tv_android_file_body()}
      needs={TELEVISIONS}
      steps={[
        m.download_tv_android_file_step_1(),
        m.download_tv_android_file_step_2(),
        m.download_tv_android_file_step_3(),
      ]}
      guide="/docs/android-tv"
    >
      <CodeBlock code={useTvAddress()} label="Downloader" language="text" />
      <OtherFile target="androidtv" />
      <FileNotes />
    </DeviceWords>
  );
}

export function AndroidTv() {
  return useGooglePlay() ? <TvFromGooglePlay /> : <TvFromFile />;
}
