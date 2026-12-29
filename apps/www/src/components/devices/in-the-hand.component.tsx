import type { Color } from 'three';
import { Device } from '#site/components/devices/device.component';
import { ScreenGlow } from '#site/components/devices/screen-glow.component';
import { ScreenLight } from '#site/components/devices/screen-light.component';
import { Screen } from '#site/components/devices/screen.component';
import { Standing } from '#site/components/devices/standing.component';
import { useScreen } from '#site/components/devices/use-screen.hook';
import { HANDHELD, LAPTOP, PHONE, type Stand, TABLET } from '#site/lib/devices/plan';

const SCREENS = { laptop: LAPTOP, tablet: TABLET, phone: PHONE, handheld: HANDHELD };

export interface InTheHandProps {
  of: keyof typeof SCREENS;
  stand: Stand;
  /** Which film of the reel is on. */
  on: number;
  /** The mean colour of its picture. Asked at every frame. */
  light: () => Color;
  /** How much the screen of a laptop lights its keys. Defaults to 3. */
  shine?: number;
}

/** A small device with KROMA on it. */
export function InTheHand({ of, stand, on, light, shine = 3 }: Readonly<InTheHandProps>) {
  const outline = SCREENS[of];
  const picture = useScreen(of, outline, on);
  return (
    <Standing stand={stand}>
      <Device of={of} />
      <Screen outline={outline} picture={picture} />
      <ScreenGlow outline={outline} light={light} strength={0.5} />
      {of === 'laptop' && <ScreenLight outline={LAPTOP} light={light} strength={shine} />}
    </Standing>
  );
}
