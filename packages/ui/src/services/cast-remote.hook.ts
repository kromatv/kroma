import type { DeviceId, KromaClient } from '@kromatv/client';
import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import { useEffect, useMemo, useRef } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';

interface CastRemoteOptions {
  /** Null while there is no session to listen with. */
  client: KromaClient | null;
  /** What this device is called on the television's list. */
  deviceName: string;
  /** The television this device drives, taken again on every connection: the
   *  server forgot it with the socket that closed. */
  driving: () => DeviceId | null;
  onOpen: () => void;
  onEvent: (event: ServerEvent) => void;
}

/** This device's place on a television's list of remotes. It rides the event
 *  socket: the server takes the device off the list when the socket closes. */
export interface CastRemote {
  take: (receiverId: DeviceId) => void;
  letGo: () => void;
}

type Handlers = Pick<CastRemoteOptions, 'onOpen' | 'onEvent'>;

const streamOf = (client: KromaClient, handlers: Handlers) =>
  new KromaEvents(client.baseUrl, {
    token: () => client.sessionToken,
    refresh: () => client.refreshSession(),
    ...handlers,
  });

/** Listens to the server's events and says over the same socket which
 *  television this device drives. */
export function useCastRemote(options: CastRemoteOptions): CastRemote {
  const { client, deviceName } = options;
  const socket = useRef<KromaEvents | null>(null);
  const take = useStableCallback((receiverId: DeviceId) => {
    socket.current?.send({ type: 'cast.control', receiverId, name: deviceName });
  });
  const letGo = useStableCallback(() => socket.current?.send({ type: 'cast.release' }));
  const onEvent = useStableCallback(options.onEvent);
  const onOpen = useStableCallback(() => {
    options.onOpen();
    const driven = options.driving();
    if (driven) {
      take(driven);
    }
  });
  useEffect(() => {
    if (!client) {
      return undefined;
    }
    const events = streamOf(client, { onOpen, onEvent });
    socket.current = events;
    events.connect();
    return () => {
      socket.current = null;
      events.close();
    };
  }, [client, onOpen, onEvent]);
  return useMemo(() => ({ take, letGo }), [take, letGo]);
}
