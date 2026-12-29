import { AndroidWays } from '#site/components/download/android-ways.component';
import { AppFile, OtherFile } from '#site/components/download/app-file.component';
import { AppleWay } from '#site/components/download/apple-way.component';
import { DeviceWords } from '#site/components/download/device-words.component';
import { m } from '#site/paraglide/messages';

export function Samsung() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: m.download_tv_samsung_title() })}
      body={m.download_tv_samsung_body()}
      needs="Tizen 6.0+"
      steps={[
        m.download_tv_samsung_step_1(),
        m.download_tv_samsung_step_2(),
        m.download_tv_samsung_step_3(),
      ]}
      guide="/docs/samsung-tv"
    >
      <AppFile target="tizen" label={m.download_for_chip({ chip: 'Samsung' })} />
      <OtherFile target="tizen-web" label={m.download_tv_samsung_older()} />
    </DeviceWords>
  );
}

export function Lg() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: m.download_tv_lg_title() })}
      body={m.download_tv_lg_body()}
      needs="webOS 4.0+"
      steps={[m.download_tv_lg_step_1(), m.download_tv_lg_step_2(), m.download_tv_lg_step_3()]}
      guide="/docs/lg-tv"
    >
      <AppFile target="webos" label={m.download_for_chip({ chip: 'LG' })} />
    </DeviceWords>
  );
}

export function AndroidTv() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Android TV' })}
      body={m.download_tv_android_body()}
      needs="Google TV · Android TV · Fire TV · Shield"
      steps={[
        m.download_tv_android_step_1(),
        m.download_tv_android_step_2(),
        m.download_tv_android_step_3(),
      ]}
      guide="/docs/android-tv"
    >
      <AndroidWays target="androidtv" name="Android TV" />
    </DeviceWords>
  );
}

export function AppleTv() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Apple TV' })}
      body={m.download_tv_apple_body()}
      steps={[
        m.download_tv_apple_step_1(),
        m.download_tv_apple_step_2(),
        m.download_tv_apple_step_3(),
      ]}
      guide="/docs/apple-tv"
    >
      <AppleWay note={m.download_tv_apple_action_hint()} />
    </DeviceWords>
  );
}

export function SteamDeck() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Steam Deck' })}
      body={m.download_tv_steamdeck_body()}
      needs="SteamOS 3.8+"
      steps={[
        m.download_tv_steamdeck_step_1(),
        m.download_tv_steamdeck_step_2(),
        m.download_tv_steamdeck_step_3(),
      ]}
      guide="/docs/steam-deck"
    >
      <AppFile target="steamdeck" label={m.download_for_chip({ chip: 'Steam Deck' })} />
    </DeviceWords>
  );
}
