import { Box } from '#ui/components/atoms/box';
import { Veil } from '#ui/components/atoms/veil';
import { styles, WHEEL_COLORS } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { gradient, promote } from '#ui/lib/style/css';

// The grade that keeps a centred form readable over ANY artwork, in two parts:
// a vertical veil that seats the frame top and bottom, and a radial one that
// sinks the middle, where the form is. Two layers rather than one
// comma-separated background, which React Native's gradients cannot express;
// the veil is a stretched <Veil> bitmap and the radial one is promoted, so
// neither full-screen gradient is rasterised more than once.
const VEIL =
  'linear-gradient(180deg, rgba(8, 8, 10, 0.86) 0%, rgba(8, 8, 10, 0.5) 20%, rgba(8, 8, 10, 0.3) 38%, rgba(8, 8, 10, 0.72) 62%, rgba(8, 8, 10, 0.97) 88%)';
const layersDefinition = styles({
  vignette: {
    ...gradient(
      'radial-gradient(58% 46% at 50% 50%, rgba(8, 8, 10, 0.72) 0%, rgba(8, 8, 10, 0.34) 58%, rgba(8, 8, 10, 0) 100%)',
    ),
    ...promote(),
  },
  foot: gradient(
    'linear-gradient(0deg, rgba(244, 180, 66, 0.07) 0%, rgba(79, 157, 224, 0.05) 46%, rgba(79, 157, 224, 0) 100%)',
  ),
});
// The wheel's warm and cool ends breathed back into the foot of the frame, so
// the rule below reads as where a gradient lands rather than as a sticker.
const FOOT_H = 190;
const RULE_H = 3;

/** What makes a form readable over any artwork, and the KROMA wheel drawn as a
 *  rule along the bottom edge. */
export function SplashGrade() {
  const layers = useStyles(layersDefinition);
  return (
    <>
      <Veil ramp={VEIL} />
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
