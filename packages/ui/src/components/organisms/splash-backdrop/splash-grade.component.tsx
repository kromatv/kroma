import { Box } from '#ui/components/atoms/box';
import { Veil } from '#ui/components/atoms/veil';
import { styles, WHEEL_COLORS } from '#ui/core';
import { gradient, promote } from '#ui/lib/style/css';
import { SPLASH_VEIL, SPLASH_VIGNETTE } from '#ui/lib/brand/splash-look';

// Two layers: React Native cannot stack two gradients in one background.
const layers = styles({
  vignette: {
    ...gradient(SPLASH_VIGNETTE),
    ...promote(),
  },
  foot: gradient(
    'linear-gradient(0deg, rgba(244, 180, 66, 0.07) 0%, rgba(79, 157, 224, 0.05) 46%, rgba(79, 157, 224, 0) 100%)',
  ),
});
const FOOT_H = 190;
const RULE_H = 3;

/** What makes a form readable over any artwork, and the KROMA wheel drawn as a
 *  rule along the bottom edge. */
export function SplashGrade() {
  return (
    <>
      <Veil ramp={SPLASH_VEIL} />
      <Box fill style={layers.vignette} />
      <Box absolute start={0} end={0} bottom={0} h={FOOT_H} style={layers.foot} />
      <Box absolute start={0} end={0} bottom={0} h={RULE_H} row>
        {WHEEL_COLORS.map((segment) => (
          <Box key={segment} flex bg={segment} />
        ))}
      </Box>
    </>
  );
}
