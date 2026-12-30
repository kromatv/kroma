import { AndroidWays } from '#site/components/download/android-ways.component';
import { AppleWay } from '#site/components/download/apple-way.component';
import { DeviceWords } from '#site/components/download/device-words.component';
import { leftToRight } from '#site/lib/left-to-right';
import { m } from '#site/paraglide/messages';

export function Iphone() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'iPhone & iPad' })}
      body={m.download_mobile_apple_body()}
      steps={[
        m.download_mobile_apple_step_1(),
        m.download_mobile_apple_step_2(),
        m.download_mobile_apple_step_3(),
      ]}
      guide="/docs/mobile"
    >
      <AppleWay note={leftToRight('iOS 16+ · iPadOS 16+')} />
    </DeviceWords>
  );
}

export function Android() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Android' })}
      body={m.download_mobile_android_body()}
      steps={[
        m.download_mobile_android_step_1(),
        m.download_mobile_android_step_2(),
        m.download_mobile_android_step_3(),
      ]}
      guide="/docs/mobile"
    >
      <AndroidWays target="android" name="Android" />
    </DeviceWords>
  );
}
