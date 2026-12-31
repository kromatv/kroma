import type { DeviceId, KromaClient } from '@kromatv/client';
import type { CastCommand, CastReceiver } from '@kromatv/client/cast';
import type { ItemId } from '@kromatv/client/media';
import { useMemo } from 'react';
import type { Cast, CastFailure, CastFrom } from './cast-context';
import { castFailureOf } from './cast-failure';
import { type CastHeld, kromaDriven, lettingGo } from './use-cast-held.hook';
import { baseOf, orderedBase } from './cast-position';
import type { CastRemote } from './cast-remote.hook';

type Play = Extract<CastCommand, { type: 'play' }>;

interface Sender {
  client: KromaClient | null;
  set: CastHeld['set'];
  latest: CastHeld['latest'];
  remote: CastRemote;
  refresh: () => void;
  bringBack: (receiverId: DeviceId, play?: Play) => Promise<CastFailure | null>;
}

interface CastOrders extends Pick<Cast, 'playOn' | 'send' | 'select'> {
  /** Lets the driven KROMA TV go, for another kind of device to be driven. */
  release: () => void;
}

const rowOf = ({ latest }: Sender, receiverId: DeviceId | null): CastReceiver | undefined =>
  latest.current.receivers.find((row) => row.id === receiverId);

async function order(
  { client, set, refresh }: Sender,
  receiverId: DeviceId,
  command: CastCommand,
): Promise<CastFailure | null> {
  if (!client) {
    return 'cast.failed';
  }
  set.base((was) => orderedBase(was, { receiverId, command }));
  try {
    await client.cast.command(receiverId, command);
    set.error(null);
    return null;
  } catch (error) {
    const failure = castFailureOf(error);
    set.error(failure);
    if (failure === 'cast.gone') {
      set.activeId(lettingGo(receiverId));
      refresh();
    }
    return failure;
  }
}

async function start(
  sender: Sender,
  receiverId: DeviceId,
  play: Play & { positionMs: number },
): Promise<CastFailure | null> {
  if (rowOf(sender, receiverId)?.asleep) {
    return sender.bringBack(receiverId, play);
  }
  const failure = await order(sender, receiverId, play);
  if (!failure) {
    sender.set.activeId(receiverId);
    sender.remote.take(receiverId);
    sender.set.base({
      id: receiverId,
      positionMs: play.positionMs,
      playing: false,
      at: Date.now(),
    });
  }
  return failure;
}

function drive(sender: Sender, receiverId: DeviceId | null): void {
  const { set, remote, bringBack } = sender;
  const row = rowOf(sender, receiverId);
  if (row?.asleep) {
    void bringBack(row.id);
    return;
  }
  set.activeId(receiverId);
  set.error(null);
  if (receiverId) {
    remote.take(receiverId);
  } else {
    remote.letGo();
  }
  set.base(row ? baseOf(row) : null);
}

function release({ latest, remote, set }: Sender): void {
  if (kromaDriven(latest.current)) {
    remote.letGo();
  }
  set.base(null);
}

/** What a sender can ask of the KROMA TVs. A television that is off is brought
 *  back first. */
export function useCastOrders(
  activeId: DeviceId | null,
  { client, set, latest, remote, refresh, bringBack }: Sender,
): CastOrders {
  const calls = useMemo(() => {
    const sender = { client, set, latest, remote, refresh, bringBack };
    return {
      playOn: (receiverId: DeviceId, itemId: ItemId, { positionMs = 0, roomId }: CastFrom = {}) =>
        start(sender, receiverId, {
          type: 'play',
          itemId,
          positionMs: Math.round(positionMs),
          roomId,
        }),
      sendTo: (receiverId: DeviceId, command: CastCommand) => order(sender, receiverId, command),
      select: (receiverId: DeviceId | null) => drive(sender, receiverId),
      release: () => release(sender),
    };
  }, [client, set, latest, remote, refresh, bringBack]);
  return useMemo(() => {
    const { sendTo, ...others } = calls;
    const send = (command: CastCommand) =>
      activeId ? sendTo(activeId, command) : Promise.resolve<CastFailure>('cast.failed');
    return { ...others, send };
  }, [calls, activeId]);
}
