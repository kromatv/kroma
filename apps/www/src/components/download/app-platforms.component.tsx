import { useState, useSyncExternalStore } from 'react';
import { type Device, DevicePick } from '#site/components/download/device-pick.component';
import { DesktopFamily } from '#site/components/download/families/desktop.component';
import { family } from '#site/components/download/families/meta';
import { MobileFamily } from '#site/components/download/families/mobile.component';
import { NasFamily } from '#site/components/download/families/nas.component';
import { TvFamily } from '#site/components/download/families/tv.component';
import { guessPlatform } from '#site/lib/platform';

const subscribeNever = () => () => undefined;
const clientDevice = (): Device => {
  const guess = guessPlatform(navigator.userAgent);
  if (!guess) {
    return 'macos';
  }
  if (guess.family !== 'desktop') {
    return guess.family;
  }
  if (guess.targets.includes('windows-exe')) {
    return 'windows';
  }
  if (guess.targets.includes('linux-appimage')) {
    return 'linux';
  }
  return 'macos';
};
const serverDevice = (): Device => 'macos';

/** A single focused download, with every other device one click away. */
export function AppPlatforms() {
  const detected = useSyncExternalStore(subscribeNever, clientDevice, serverDevice);
  const [chosen, setChosen] = useState<Device | null>(null);
  const selected = chosen ?? detected;
  const devices = [
    { id: 'macos', title: 'macOS' },
    { id: 'windows', title: 'Windows' },
    { id: 'linux', title: 'Linux' },
    { id: 'tv', title: family('tv').title },
    { id: 'mobile', title: family('mobile').title },
    { id: 'nas', title: family('nas').title },
  ] as const;
  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-16">
      <DevicePick devices={devices} selected={selected} onChoose={setChosen} />
      <div id="download-platforms" className="overflow-hidden rounded-3xl bg-surface-1">
        {selected === 'tv' && <TvFamily />}
        {selected === 'mobile' && <MobileFamily />}
        {selected === 'nas' && <NasFamily />}
        {(selected === 'macos' || selected === 'windows' || selected === 'linux') && (
          <DesktopFamily platform={selected} />
        )}
      </div>
    </div>
  );
}
