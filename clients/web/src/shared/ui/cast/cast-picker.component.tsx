import type { DeviceId } from '@kromatv/client';
import { useCast, useT } from '@kromatv/ui';
import { Dialog, EmptyState, ListRow } from '@kromatv/ui/kit';
import { createCallable } from 'react-call';
import { type AirPlayChoice, AirPlayRow } from './airplay-row.component';
import { CastReceiverRow, DeviceRow } from './cast-receiver-row.component';

export interface CastPickerProps {
  offerLocal?: boolean;
  /** AirPlay, listed beside the televisions while the player can reach it. */
  airPlay?: AirPlayChoice | null;
}

type Picked = DeviceId | null | undefined;

function Screens({
  offerLocal,
  airPlay,
  onPick,
}: Readonly<CastPickerProps & { onPick: (picked: Picked) => void }>) {
  const t = useT();
  const { receivers, active } = useCast();
  return (
    <ListRow.Group size="sm">
      {offerLocal ? (
        <DeviceRow
          icon="device-desktop"
          name={t('cast.thisDevice')}
          detail={t('cast.playHere')}
          selected={!active}
          onPick={() => onPick(null)}
        />
      ) : null}
      {receivers.map((receiver) => (
        <CastReceiverRow
          key={receiver.id}
          receiver={receiver}
          selected={active?.id === receiver.id}
          onPick={() => onPick(receiver.id)}
        />
      ))}
      {airPlay ? <AirPlayRow airPlay={airPlay} onPicked={() => onPick(undefined)} /> : null}
    </ListRow.Group>
  );
}

function NoScreen() {
  const t = useT();
  return (
    <EmptyState.Root size="sm">
      <EmptyState.Title>{t('cast.noDevices')}</EmptyState.Title>
      <EmptyState.Hint>{t('cast.noDevicesHint')}</EmptyState.Hint>
    </EmptyState.Root>
  );
}

export const CastPicker = createCallable<CastPickerProps, Picked>(({ call, ...offer }) => {
  const t = useT();
  const { receivers } = useCast();
  const elsewhere = receivers.length > 0 || Boolean(offer.airPlay);
  return (
    <Dialog.Root open title={t('cast.title')} onClose={() => call.end(undefined)} width="md">
      {elsewhere || offer.offerLocal ? (
        <Screens {...offer} onPick={(picked) => call.end(picked)} />
      ) : null}
      {elsewhere ? null : <NoScreen />}
    </Dialog.Root>
  );
});

/** Ask which screen to play on. Resolves the receiver id, `null` for "this
 * device", or `undefined` when dismissed. */
export const castPicker = (props: CastPickerProps = {}): Promise<Picked> => CastPicker.call(props);
