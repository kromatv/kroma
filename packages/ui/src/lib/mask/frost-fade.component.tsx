import { StyleSheet, View, type ViewStyle } from 'react-native';
import { activeTheme, groundShade, useStyleScope } from '#ui/core';
import { gradient } from '#ui/lib/style/css';
import { BlurFade, useBlurFades } from './blur-fade.component';
import { easedStops } from './eased';

const TAIL = 32;
const TITLE_FOOT = 12;
const GROUND_SHARE = 0.5;

const bandStyle = (height: number): ViewStyle => ({
  position: 'absolute',
  top: 0,
  start: 0,
  end: 0,
  height,
  pointerEvents: 'none',
});

/** The top edge of a page, dissolved: what passes under it is blurred down to
 *  `inset` and lost in the ground colour, both thinning out to nothing a little
 *  below, with no line where they end. Where nothing can blur, the ground alone
 *  covers it. */
export function FrostFade({ inset }: Readonly<{ inset: number }>) {
  const theme = activeTheme(useStyleScope().theme);
  const blurs = useBlurFades() && inset > 0;
  const height = inset + TAIL;
  const whole = Math.max(inset - TITLE_FOOT, 0);
  const ground = easedStops(blurs ? inset * GROUND_SHARE : whole, height).map(
    ({ y, left }) => `${groundShade(left, theme)} ${y}px`,
  );

  return (
    <View style={bandStyle(height)}>
      {blurs ? <BlurFade whole={whole} height={height} /> : null}
      <View
        style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${ground.join(', ')})`)]}
      />
    </View>
  );
}
