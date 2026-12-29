import { Box, OnGround } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

interface BandProps {
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** A section with a ground of its own, which the ends of its rows let through. */
export function Band({ style, children }: Readonly<BandProps>) {
  return (
    <OnGround value={false}>
      <Box style={style}>{children}</Box>
    </OnGround>
  );
}
