import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { fontSizes as textSizes } from '#ui/core/tokens';

interface SplashCaptionProps {
  caption: string;
  eyebrow: string | undefined;
}

/** The corner caption. Bounded on both sides and cut to one line, or a long
 *  title on a portrait phone runs off the edge. */
export function SplashCaption({ caption, eyebrow }: Readonly<SplashCaptionProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box absolute start={20} end={20} bottom={20} row align="center" justify="flex-end" gap={13}>
      {eyebrow ? (
        <>
          <Text variant="overline" color="white/50" style={s.eyebrow}>
            {eyebrow}
          </Text>
          <Box w={16} h={1} bg="white/30" />
        </>
      ) : null}
      <Text color="white/90" lines={1} style={s.caption}>
        {caption}
      </Text>
    </Box>
  );
}

const sDefinition = styles({
  eyebrow: { fontSize: textSizes.micro, letterSpacing: 2.6, shrink: 0 },
  caption: { fontSize: textSizes.compactLabel, fontWeight: '500', shrink: 1 },
});
