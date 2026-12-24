import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { fontSizes as textSizes, space, typeSpec as textRoles } from '#ui/core/tokens';
import { useEntryDefaults } from '#ui/lib/field/field-shell';

interface SplashCaptionProps {
  caption: string;
  eyebrow: string | undefined;
}

/** The corner caption. Bounded on both sides and cut to one line, or a long
 *  title on a portrait phone runs off the edge. */
export function SplashCaption({ caption, eyebrow }: Readonly<SplashCaptionProps>) {
  const s = useStyles(sDefinition);
  const tv = useEntryDefaults().size === 'tv';
  return (
    <Box style={tv ? s.cornerTv : s.corner}>
      {eyebrow ? (
        <>
          <Text variant={tv ? 'overlineTv' : 'overline'} color="white/50" style={s.eyebrow}>
            {eyebrow}
          </Text>
          <Box w={16} h={1} bg="white/30" />
        </>
      ) : null}
      <Text color="white/90" lines={1} style={tv ? s.captionTv : s.caption}>
        {caption}
      </Text>
    </Box>
  );
}

const LINE = { absolute: true, row: true, align: 'center', justify: 'flex-end', gap: 13 } as const;

const sDefinition = styles({
  corner: { ...LINE, start: 20, end: 20, bottom: 20 },
  cornerTv: { ...LINE, maxW: '28%', end: space[16], bottom: space[10] },
  eyebrow: { shrink: 0 },
  caption: { fontSize: textSizes.compactLabel, fontWeight: '500', shrink: 1 },
  captionTv: { fontSize: textRoles.metaTv.size, fontWeight: '500', shrink: 1 },
});
