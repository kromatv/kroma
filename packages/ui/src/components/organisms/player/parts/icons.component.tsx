// Shared player glyphs for web + TV. Each entry names the design's intent
// rather than the drawing, so the chrome asks for "the rewind glyph".

import { Icon, type IconName } from '#ui/components/atoms/icon';
import { activeTheme, type ColorToken, color as paint, useStyleScope } from '#ui/core';
import { Path, Svg } from '#ui/lib/host/svg.component';

type P = Readonly<{ size?: number; thickness?: number; color?: ColorToken | (string & {}) }>;

function glyph(name: IconName, defaultSize: number, defaultThickness?: number) {
  return function Glyph({ size = defaultSize, thickness = defaultThickness, color }: P) {
    return <Icon name={name} size={size} thickness={thickness} color={color ?? '#FFFFFF'} />;
  };
}

export const IconPlay = glyph('player-play-filled', 30);
export const IconPause = glyph('player-pause-filled', 28);
export const SKIP_BACK_ICON: IconName = 'arrow-back-up';
export const SKIP_FORWARD_ICON: IconName = 'arrow-forward-up';
export const IconSkipBack = glyph(SKIP_BACK_ICON, 27, 1.8);
export const IconSkipForward = glyph(SKIP_FORWARD_ICON, 27, 1.8);
export const IconNext = glyph('player-track-next-filled', 24);
export const IconVolHigh = glyph('volume', 22, 1.8);
export const IconVolLow = glyph('volume-2', 22, 1.8);
export const IconVolMin = glyph('volume-3', 22, 1.8);
export const IconMute = glyph('volume-off', 22, 1.8);
export const IconSubtitles = glyph('badge-cc', 22, 1.8);
export const IconAudioTrack = glyph('wave-sine', 22, 1.8);
export const IconGear = glyph('settings', 22, 1.8);
export const IconPip = glyph('picture-in-picture', 22, 1.8);
export const IconCast = glyph('cast', 22, 1.8);
export const IconFullscreen = glyph('maximize', 22, 1.8);
export const IconFullscreenExit = glyph('minimize', 22, 1.8);
export const IconForward = glyph('chevron-right', 20, 2);
export const IconExpand = glyph('chevron-up', 22, 2);
export const IconCollapse = glyph('chevron-down', 22, 2);
export const IconClose = glyph('x', 18, 1.8);
export const IconOk = glyph('check', 18, 2.2);
export const IconAi = glyph('sparkles', 13, 2);
export const IconDelete = glyph('trash', 16, 1.8);
export const IconStats = glyph('chart-bar', 22, 1.8);
export const IconQuality = glyph('badge-4k', 22, 1.8);
export const IconAudioFilter = glyph('adjustments-horizontal', 22, 1.8);
export const IconAmbient = glyph('bulb', 22, 1.8);
export const IconAppearance = glyph('typography', 22, 1.8);
export const IconSpeed = glyph('gauge', 22, 1.8);
export const IconChapters = glyph('list-details', 22, 1.8);
export const IconReport = glyph('flag', 22, 1.8);
export const IconStop = glyph('player-stop-filled', 52);
export const IconEndsAt = glyph('clock', 15, 1.8);
export const IconRestart = glyph('rotate-clockwise-2', 18, 1.8);

const AIRPLAY_SCREEN =
  'M7 16h-3a1 1 0 0 1 -1 -1v-10a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-3';
const AIRPLAY_TRIANGLE = 'M12 15l5 6h-10z';

/** AirPlay's mark, a screen over a triangle, drawn in Tabler's outline style. */
export function IconAirPlay({ size = 22, thickness = 1.8, color }: P) {
  const scope = useStyleScope();
  const stroke = {
    fill: 'none',
    stroke: paint(color ?? '#FFFFFF', activeTheme(scope.theme)),
    strokeWidth: thickness,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <Path d={AIRPLAY_SCREEN} {...stroke} />
      <Path d={AIRPLAY_TRIANGLE} {...stroke} />
    </Svg>
  );
}
