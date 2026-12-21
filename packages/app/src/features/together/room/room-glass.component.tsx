import { Box, type BoxProps, backdropBlur, styles, useStyles } from '@kromatv/ui/kit';

const sDefinition = styles({
  glass: { bg: 'black/58', border: 'tint/12' },
  frost: backdropBlur(12),
});

/** A box of the frosted dark material a room draws over the picture. */
export function RoomGlass({ style, ...box }: Readonly<BoxProps>) {
  const s = useStyles(sDefinition);
  return <Box {...box} style={[s.glass, s.frost, style]} />;
}
