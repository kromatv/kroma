import { Box, type BoxProps, Frost } from '@kromatv/ui/kit';

/** A box of the frosted dark material a room draws over the picture. */
export function RoomGlass(box: Readonly<BoxProps>) {
  return (
    <Frost>
      <Box bg="black/58" border="tint/12" {...box} />
    </Frost>
  );
}
