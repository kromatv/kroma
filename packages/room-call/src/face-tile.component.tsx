import type { Watcher } from '@kromatv/client/together';
import type { CallPicture, FacePictureProps } from '@kromatv/core';
import { useSpeaking } from '@kromatv/core/react';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import type { ComponentType, ReactNode } from 'react';

const RING = 3;

const sDefinition = styles({
  tile: { overflow: 'hidden', bg: 'black', borderWidth: RING },
  picture: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 },
});

interface FaceTileProps {
  person: Watcher;
  size: number;
  picture: CallPicture | undefined;
  mirrored?: boolean;
  Face: ComponentType<FacePictureProps> | undefined;
  children: ReactNode;
}

/** The face of someone whose camera is on, in a disc `size` px across, ringed
 *  bright while they are heard (PLAY-145). `Face` draws the `picture` as the
 *  shell can, `mirrored` for the person's own; `children`, their avatar, show
 *  until it comes. */
export function FaceTile({
  person,
  size,
  picture,
  mirrored = false,
  Face,
  children,
}: Readonly<FaceTileProps>) {
  const s = useStyles(sDefinition);
  const heard = useSpeaking(person.userId);
  return (
    <Box
      w={size}
      h={size}
      center
      radius="circle"
      border={heard ? 'white' : 'tint/20'}
      style={s.tile}
      role="img"
      accessibilityLabel={person.name}
    >
      {children}
      {picture && Face ? (
        <Box style={s.picture}>
          <Face picture={picture} mirrored={mirrored} />
        </Box>
      ) : null}
    </Box>
  );
}
