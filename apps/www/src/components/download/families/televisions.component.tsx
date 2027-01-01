import { AppFile, OtherFile } from '#site/components/download/app-file.component';
import { AppleWay } from '#site/components/download/apple-way.component';
import { DeviceWords } from '#site/components/download/device-words.component';
import { InstallerWay } from '#site/components/download/installer-way.component';
import { useInstaller } from '#site/components/download/use-installer.hook';
import { m } from '#site/paraglide/messages';

export function Samsung() {
  const { command } = useInstaller('tizen');
  return (
    <DeviceWords
      title={m.download_title_for({ name: m.download_tv_samsung_title() })}
      body={m.download_tv_samsung_body()}
      steps={[
        m.download_tv_samsung_step_1(),
        m.download_tv_samsung_step_2(),
        m.download_tv_samsung_step_3({ command }),
      ]}
      guide="/docs/samsung-tv"
    >
      <InstallerWay target="tizen">
        <OtherFile target="tizen-web" label={m.download_tv_samsung_older()} />
      </InstallerWay>
    </DeviceWords>
  );
}

export function Lg() {
  const { command } = useInstaller('webos');
  return (
    <DeviceWords
      title={m.download_title_for({ name: m.download_tv_lg_title() })}
      body={m.download_tv_lg_body()}
      steps={[
        m.download_tv_lg_step_1(),
        m.download_tv_lg_step_2(),
        m.download_tv_lg_step_3({ command }),
      ]}
      guide="/docs/lg-tv"
    >
      <InstallerWay target="webos" />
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
