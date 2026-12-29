import { PreviewClipsProvider } from '@kromatv/ui';
import { type ReactNode, useState } from 'react';
import { useSession } from '#mobile/lib/session';
import { decodesAv1 } from '../../modules/video-decoders';

/** The preview clips of whoever is signed in, silent until they ask for the sound. */
export function PhoneClipsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { user } = useSession();
  const [av1] = useState(decodesAv1);
  return (
    <PreviewClipsProvider user={user} av1={av1} first="silent">
      {children}
    </PreviewClipsProvider>
  );
}
