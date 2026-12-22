import type { CastReceiver } from '@kromatv/client/cast';
import { useCast } from '@kromatv/ui';
import { Button, EmptyState } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { receiverIcon } from '#mobile/components/cast/receiver-face';
import { RemoteDevice } from '#mobile/components/cast/remote-device.component';
import { RemoteHeader } from '#mobile/components/cast/remote-header.component';
import { RemotePlayback } from '#mobile/components/cast/remote-playback.component';
import { RemoteRoom, RemoteRoomActions } from '#mobile/components/cast/remote-room.component';
import { TrackSheets } from '#mobile/components/cast/track-sheets.component';
import { EmptyPage } from '#mobile/components/empty-page.component';
import { Screen, type SheetHandle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { goBack } from '#mobile/lib/nav';

export default function CastRemoteScreen() {
  const { active } = useCast();
  return active ? <Remote device={active} /> : <NoDevice />;
}

function Remote({ device }: Readonly<{ device: CastReceiver }>) {
  const audio = useRef<SheetHandle>(null);
  const subtitles = useRef<SheetHandle>(null);
  const { name, nowPlaying } = device;

  return (
    <RemoteRoom>
      <Screen>
        <RemoteHeader title={name}>
          <RemoteRoomActions />
        </RemoteHeader>
        <RemoteDevice device={device} />
        {nowPlaying ? (
          <RemotePlayback
            playing={nowPlaying}
            deviceName={name}
            onAudio={() => audio.current?.present()}
            onSubtitles={() => subtitles.current?.present()}
          />
        ) : (
          <IdleDevice device={device} />
        )}
        <TrackSheets playing={nowPlaying} audio={audio} subtitles={subtitles} />
      </Screen>
    </RemoteRoom>
  );
}

function NoDevice() {
  const t = useT();
  return (
    <Screen>
      <RemoteHeader title={t('cast.remote')} />
      <EmptyPage icon="cast" title={t('cast.noDevices')} hint={t('cast.noDevicesHint')} />
    </Screen>
  );
}

function IdleDevice({ device }: Readonly<{ device: CastReceiver }>) {
  const t = useT();
  const router = useRouter();
  const { select } = useCast();
  const disconnect = () => {
    select(null);
    goBack(router);
  };
  return (
    <EmptyState.Root layout="fill" icon={receiverIcon(device)}>
      <EmptyState.Title>{t('cast.idleTitle')}</EmptyState.Title>
      <EmptyState.Hint>{t('cast.idleHint', { device: device.name })}</EmptyState.Hint>
      <EmptyState.Actions>
        <Button variant="glass" label={t('cast.disconnect')} onPress={disconnect} />
      </EmptyState.Actions>
    </EmptyState.Root>
  );
}
