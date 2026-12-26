import { usePositionsRefresh } from '@kromatv/app';
import { lanBeacon } from '@kromatv/lan-beacon';
import { CastProvider } from '@kromatv/ui';
import * as Device from 'expo-device';
import type { ReactNode } from 'react';
import { Alert, Platform } from 'react-native';
import { useGoogleCastBridge } from '#mobile/lib/google-cast/use-google-cast-bridge.hook';
import { useT } from '#mobile/lib/i18n';
import { useSession } from '#mobile/lib/session';
import { tvReach } from '#mobile/lib/tv-reach';

/** The televisions the phone can cast to, for every screen under it. */
export function PhoneCast({ children }: Readonly<{ children: ReactNode }>) {
  const { status, user, client } = useSession();
  const t = useT();
  return (
    <CastProvider
      client={client}
      enabled={status === 'signedIn'}
      deviceName={Device.modelName ?? (Platform.OS === 'ios' ? 'iPhone' : 'Android')}
      lan={lanBeacon ?? undefined}
      googleCast={useGoogleCastBridge()}
      reach={tvReach}
      userId={user?.id ?? null}
      onRest={usePositionsRefresh(client)}
      onStopped={(reason) => Alert.alert(t('player.stoppedDefault'), reason)}
    >
      {children}
    </CastProvider>
  );
}
