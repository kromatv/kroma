import { PreviewClipsProvider } from '@kromatv/ui';
import type { ReactNode } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { usePlaybackCapabilities } from '#tv/shared/providers/playback-capabilities';

/** The preview clips of whoever watches, heard until they choose otherwise. */
export function TitleClipsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { user } = useAuth();
  const { av1 } = usePlaybackCapabilities();
  return (
    <PreviewClipsProvider user={user} av1={av1} first="sound">
      {children}
    </PreviewClipsProvider>
  );
}
