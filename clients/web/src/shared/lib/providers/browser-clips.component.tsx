import { capabilities } from '@kromatv/core';
import { PreviewClipsProvider } from '@kromatv/ui';
import { type ReactNode, useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The preview clips of whoever is signed in, silent until they ask for the sound. */
export function BrowserClipsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { user } = useAuth();
  const [av1] = useState(() => capabilities().av1);
  return (
    <PreviewClipsProvider user={user} av1={av1} first="silent">
      {children}
    </PreviewClipsProvider>
  );
}
