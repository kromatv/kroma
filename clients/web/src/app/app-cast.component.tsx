import { usePositionsRefresh } from '@kromatv/app';
import { deviceInfo } from '@kromatv/core';
import { CastProvider, useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useWebGoogleCast } from '#web/shared/lib/cast/google-cast/use-web-google-cast.hook';
import { tvReach } from '#web/shared/lib/cast/tv-reach';
import { useViewerId } from '#web/shared/lib/providers/auth-context';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const BROWSER_LABEL =
  typeof navigator === 'undefined' ? 'Web' : deviceInfo(navigator.userAgent, 'Web').label;

/** The televisions the page can cast to, for every page under it. */
export function AppCast({ children }: Readonly<{ children: ReactNode }>) {
  const { client } = useWebRuntime();
  const t = useT();
  return (
    <CastProvider
      client={client}
      enabled
      deviceName={BROWSER_LABEL}
      reach={tvReach}
      googleCast={useWebGoogleCast()}
      userId={useViewerId()}
      onRest={usePositionsRefresh(client)}
      onStopped={(reason) => toast({ message: reason || t('player.stoppedDefault') })}
    >
      {children}
    </CastProvider>
  );
}
