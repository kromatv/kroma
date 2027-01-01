import { AppFile, OtherFile } from '#site/components/download/app-file.component';
import { DeviceWords } from '#site/components/download/device-words.component';
import { ServerAddressForm } from '#site/components/download/server-address-form.component';
import { Rich } from '#site/components/rich.component';
import { TARGETS, type TargetId } from '#site/lib/release-targets';
import { m } from '#site/paraglide/messages';

const chipLabel = (target: TargetId) => m.download_for_chip({ chip: TARGETS[target].arch ?? '' });

const GUIDE = '/docs/desktop';

export function Macos() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'macOS' })}
      body={m.download_desktop_installer()}
      needs={m.download_mac_which()}
      steps={[m.download_mac_step_1(), m.download_open_app()]}
      guide={GUIDE}
    >
      <AppFile target="macos" label={chipLabel('macos')} />
      <OtherFile target="macos-native" label={m.download_new_app()} />
    </DeviceWords>
  );
}

export function Windows() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Windows' })}
      body={m.download_desktop_installer()}
      steps={[m.download_windows_step_1(), m.download_open_app()]}
      guide={GUIDE}
    >
      <AppFile target="windows-exe" label={m.download_for_chip({ chip: 'Windows' })} />
      <OtherFile target="windows-msi" />
      <OtherFile target="windows-native" label={m.download_new_app()} />
    </DeviceWords>
  );
}

export function Linux() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Linux' })}
      body={m.download_desktop_installer()}
      steps={[m.download_linux_step_1(), m.download_linux_step_2(), m.download_open_app()]}
      guide={GUIDE}
    >
      <AppFile target="linux-appimage" label={m.download_for_chip({ chip: 'Linux' })} />
      <OtherFile target="linux-deb" />
      <OtherFile target="steamdeck" label={m.download_new_app()} />
      <p className="text-sm leading-relaxed text-muted">
        <Rich to="#steam-deck">{m.download_linux_steamdeck()}</Rich>
      </p>
    </DeviceWords>
  );
}

export function Browser() {
  return (
    <DeviceWords title={m.download_in_browser()} body={m.download_nas_browser_body()}>
      <ServerAddressForm />
    </DeviceWords>
  );
}
