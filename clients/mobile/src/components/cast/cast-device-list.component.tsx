import { CheckPrompt } from '@kromatv/app';
import type { DeviceId } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import type { DiscoveredTv } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { castRowDetail, castRowState, useCast } from '@kromatv/ui';
import { Badge, ListRow } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { DeviceRow } from '#mobile/components/cast/cast-device-row.component';
import { receiverIcon, receiverOwner } from '#mobile/components/cast/receiver-face';
import { RosterEnd } from '#mobile/components/cast/roster-end.component';
import { type SignInState, useTvSignIn } from '#mobile/components/cast/tv-sign-in.hook';
import { SheetTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

export interface CastDeviceListProps {
  onPick: (receiverId: DeviceId | null) => void;
  offerLocal?: boolean;
  /** Rows of the caller's own, after the televisions: the player's AirPlay.
   *  With one, an empty roster says it is still looking rather than none. */
  more?: ReactNode;
}

/** Which screen should this play on. The cast sheet and the player's own panel
 *  both draw it. */
export function CastDeviceList(props: Readonly<CastDeviceListProps>) {
  const t = useT();
  const { receivers, pairable } = useCast();
  const signIn = useTvSignIn();
  const { asking } = signIn;

  if (asking) {
    return (
      <>
        <SheetTitle>{t('cast.title')}</SheetTitle>
        <CheckPrompt device={asking} onGrant={signIn.grant} onCancel={signIn.stopAsking} />
      </>
    );
  }

  const listed = receivers.length + pairable.length + (props.more ? 1 : 0);
  return (
    <>
      <SheetTitle>{t('cast.title')}</SheetTitle>
      <DeviceRows {...props} signIn={signIn} />
      <RosterEnd listed={listed} />
    </>
  );
}

type DeviceRowsProps = CastDeviceListProps & { signIn: ReturnType<typeof useTvSignIn> };

function DeviceRows({ onPick, offerLocal = true, more, signIn }: Readonly<DeviceRowsProps>) {
  const { receivers, pairable } = useCast();
  if (!offerLocal && !more && receivers.length + pairable.length === 0) {
    return null;
  }
  return (
    <ListRow.Group>
      {offerLocal ? <ThisDeviceRow onPress={() => onPick(null)} /> : null}
      {receivers.map((receiver) => (
        <ReceiverRow key={receiver.id} receiver={receiver} onPress={() => onPick(receiver.id)} />
      ))}
      {pairable.map((tv) => (
        <PairableRow
          key={tv.handle}
          tv={tv}
          state={signIn.stateOf(tv)}
          onPress={() => signIn.start(tv)}
        />
      ))}
      {more}
    </ListRow.Group>
  );
}

function ThisDeviceRow({ onPress }: Readonly<{ onPress: () => void }>) {
  const t = useT();
  const { active } = useCast();

  return (
    <DeviceRow
      icon="device-mobile"
      name={t('cast.thisDevice')}
      detail={active ? t('cast.disconnect') : t('cast.playHere')}
      selected={!active}
      onPress={onPress}
    />
  );
}

function ReceiverRow(props: Readonly<{ receiver: CastReceiver; onPress: () => void }>) {
  const { receiver, onPress } = props;
  const t = useT();
  const cast = useCast();
  const detail = castRowDetail(receiver, castRowState(receiver, cast), t);

  return (
    <DeviceRow
      icon={receiverIcon(receiver)}
      name={receiver.name}
      detail={detail.idle ? `${receiverOwner(receiver, t)} · ${detail.text}` : detail.text}
      selected={cast.active?.id === receiver.id}
      onPress={onPress}
    />
  );
}

interface PairableRowProps {
  tv: DiscoveredTv;
  state: SignInState | null;
  onPress: () => void;
}

function PairableRow({ tv, state, onPress }: Readonly<PairableRowProps>) {
  const t = useT();

  return (
    <DeviceRow
      icon="device-tv"
      name={tv.name}
      detail={signInDetail(state, t)}
      trailing={state || !tv.check ? undefined : <Badge tone="neutral">{tv.check}</Badge>}
      selected={false}
      onPress={state === 'done' ? undefined : onPress}
    />
  );
}

function signInDetail(state: SignInState | null, t: Translate): string {
  switch (state) {
    case null:
      return t('cast.signInThisTv');
    case 'signingIn':
      return t('handoff.connecting');
    case 'done':
      return t('handoff.rowDone');
    default:
      return t(`handoff.${state}`);
  }
}
