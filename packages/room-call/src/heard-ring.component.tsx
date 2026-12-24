import type { UserId } from '@kromatv/client/accounts';
import { useSpeaking } from '@kromatv/core/react';
import { Box, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const RING = 2;

const s = styles({ heard: { borderWidth: RING } });

/** The round face in `children`, ringed bright while `userId` is heard in the
 *  room's call around it (PLAY-145). */
export function HeardRing({ userId, children }: Readonly<{ userId: UserId; children: ReactNode }>) {
  const heard = useSpeaking(userId);
  return (
    <Box>
      {children}
      {heard ? <Box fill radius="circle" border="text" style={s.heard} /> : null}
    </Box>
  );
}
