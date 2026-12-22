// Registers this TV as a cast receiver: announces itself over the event
// socket and applies remote commands, with an HTTP polling fallback for
// when the socket won't come up. Renders nothing.

import type { KromaClient } from '@kromatv/client';
import type { CastCommand, CastController, CastWakeHint } from '@kromatv/client/cast';
import { KromaEvents } from '@kromatv/client/events';
import { beaconTxt, type LanDiscoveryBridge } from '@kromatv/core';
import { useForeground, useT } from '@kromatv/ui';
import { Avatar, toast } from '@kromatv/ui/kit';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useDevicePreferences } from '#tv/shared/settings/device-preferences';
import { useAuth } from '#tv/shared/providers/auth';
import { useEnv } from '#tv/shared/providers/env';
import { useNav } from '#tv/shared/navigation/router';
import { useStoredPref } from '#tv/shared/settings/store';
import { applyCastCommand } from '#tv/features/cast/apply-command';
import { CastPlaybackProvider, useCastBridge } from '#tv/shared/cast/cast-bridge';
import { isPlaying } from '#tv/shared/cast/cast-report';
import { CastControllersProvider, useCastControllerStore } from '#tv/shared/cast/controllers';
import { useForgetWake } from '#tv/features/cast/forget-wake.hook';
import { watchWakeHint, type WakeHintSource } from '#tv/features/cast/wake-hint';
import { createDeviceIdentity, type DeviceIdentity } from '#tv/shared/device/device-identity';

const POSITION_BEAT_MS = 1000;
const FALLBACK_BEAT_MS = 10_000;

/** Mounts the cast receiver above the router so casting works even on the
 * signed-out picker; `client` is a prop (not `useClient()`) because it may
 * legitimately be null before a server is configured. */
export function CastReceiverProvider({
  client,
  lan,
  wake,
  name,
  children,
  identity: suppliedIdentity,
}: Readonly<{
  client: KromaClient | null;
  lan?: LanDiscoveryBridge;
  wake?: WakeHintSource;
  name: string;
  children: ReactNode;
  identity?: DeviceIdentity;
}>) {
  const [ownedIdentity] = useState(createDeviceIdentity);
  const identity = suppliedIdentity ?? ownedIdentity;
  return (
    <CastControllersProvider>
      <CastPlaybackProvider>
        {client ? (
          <CastReceiver client={client} lan={lan} wake={wake} name={name} identity={identity} />
        ) : null}
        {children}
      </CastPlaybackProvider>
    </CastControllersProvider>
  );
}

function CastReceiver({
  client,
  lan,
  wake,
  name,
  identity: deviceId,
}: Readonly<{
  identity: DeviceIdentity;
  client: KromaClient;
  lan?: LanDiscoveryBridge;
  wake?: WakeHintSource;
  name: string;
}>) {
  const { setCastControllers, setCastUplink } = useCastControllerStore();
  const bridge = useCastBridge();
  const { castReport, onCastReportChange } = bridge;
  const nav = useNav();
  const t = useT();
  const { user, ready } = useAuth();
  const viewer = user?.id ?? null;
  const { platform } = useEnv();
  const [castable] = useStoredPref(useDevicePreferences().castReceiver);

  // Read through a ref so the effect below doesn't reconnect on every render.
  const deps = useRef({ client, nav, t, platform, name, bridge, viewer });
  useEffect(() => {
    deps.current = { client, nav, t, platform, name, bridge, viewer };
  });

  const applied = useRef(0);
  const signedIn = ready && Boolean(user);
  const inFront = useForeground();

  useForgetWake({ client, deviceId, signedIn, castable });

  // Say on the link that this television is up and castable, for as long as it
  // is. The phone's picker is fed by the server, which knows whose television
  // this is; hearing the record only makes the row appear at once instead of on
  // the next beat, and makes it appear at all when the roster is a moment
  // behind. Nothing here authorizes anything.
  //
  // A device can only have ONE record on the link, and this is one of the two
  // that want it: the handoff beacon publishes the other while signed OUT. They
  // are mutually exclusive on `signedIn`, and React runs every cleanup in a
  // commit before any create, so the handover never leaves the link silent.
  // Adding a third publisher would break that, and should instead go through a
  // single owner.
  useEffect(() => {
    if (!signedIn || castable === 'off') {
      return undefined;
    }
    const publish = lan?.publish;
    if (!publish) {
      return undefined;
    }
    try {
      return publish({
        name,
        txt: beaconTxt({ state: 'ready', name, platform, receiver: deviceId() }),
      });
    } catch {
      // A platform that refuses to publish still casts through the server.
      return undefined;
    }
  }, [signedIn, castable, platform, lan, name, deviceId]);

  useEffect(() => {
    if (!signedIn || castable === 'off' || !inFront) {
      return undefined;
    }
    const id = deviceId();
    let stopped = false;
    let fallback: ReturnType<typeof setTimeout> | undefined;
    let drift: ReturnType<typeof setInterval> | undefined;
    // Ack for `cast.hello`: set once the server broadcasts our row back. An
    // older server ignores the hello, so this stays false and the HTTP
    // fallback below takes over.
    let attached = false;
    let hint: CastWakeHint | undefined;

    const apply = async (seq: number, command: CastCommand) => {
      if (seq <= applied.current) {
        return;
      }
      applied.current = seq;
      await applyCastCommand(command, deps.current);
      events.send({ type: 'cast.ack', seq });
    };

    const announceJoins = (joined: CastController[]) => {
      for (const who of joined) {
        toast({
          message: deps.current.t('cast.remoteJoined', { user: who.username }),
          detail: who.name,
          icon: (
            <Avatar
              name={who.username}
              seed={who.username}
              size={40}
              roundness={0.35}
              src={deps.current.client.media.artwork.resolve(who.avatarUrl ?? undefined, 40)}
            />
          ),
          tone: 'success',
        });
      }
    };

    const pushState = () =>
      events.send({ type: 'cast.state', playback: castReport(deps.current.t) });

    const beat = async () => {
      if (stopped || (events.open && attached)) {
        if (!stopped) {
          fallback = setTimeout(() => {
            void beat();
          }, FALLBACK_BEAT_MS);
        }
        return;
      }
      try {
        const reply = await deps.current.client.cast.announce({
          receiverId: id,
          name: deps.current.name,
          platform: deps.current.platform,
          lastAppliedSeq: applied.current,
          playback: castReport(deps.current.t) ?? undefined,
          wake: hint,
        });
        for (const { seq, command } of reply.commands) {
          await apply(seq, command);
        }
      } catch {
        // Swallowed: the next beat re-registers this TV; the roster just
        // omits it meanwhile.
      }
      if (!stopped) {
        fallback = setTimeout(() => {
          void beat();
        }, FALLBACK_BEAT_MS);
      }
    };

    const hello = () =>
      events.send({
        type: 'cast.hello',
        receiverId: id,
        name: deps.current.name,
        platform: deps.current.platform,
        wake: hint,
      });

    // Commands are addressed to the signed-in account, so another
    // household's orders never reach this socket.
    const events = new KromaEvents(client.baseUrl, {
      // Per-client bearer (multi-server), not the shared single-session
      // module web/phone use.
      token: () => deps.current.client.sessionToken,
      // The server forgets this receiver the moment its socket closes.
      onOpen: () => {
        hello();
        pushState();
        // The top bar can now hang up on a remote: kicking one is a message on
        // this very socket.
        setCastUplink((message) => events.send(message));
      },
      onClose: () => {
        attached = false;
        applied.current = 0;
        // The remotes were driving us THROUGH that socket; with it gone the
        // server has already dropped them, so the top bar must not keep
        // advertising a list nothing can act on.
        setCastUplink(null);
      },
      onEvent: (e) => {
        if (e.type === 'cast.receiver' && e.receiver.id === id) {
          attached = true;
          announceJoins(setCastControllers(e.receiver.controllers));
        } else if (e.type === 'cast.receiver.gone' && e.receiverId === id) {
          attached = false;
          setCastControllers([]);
        } else if (e.type === 'cast.command' && e.receiverId === id) {
          void apply(e.seq, e.command);
        }
      },
    });

    // Push on change, and once a second while a film plays, so a remote is
    // never more than a second from the picture.
    const unsubscribe = onCastReportChange(pushState);
    drift = setInterval(() => {
      if (isPlaying(castReport(deps.current.t))) {
        pushState();
      }
    }, POSITION_BEAT_MS);

    events.connect();
    void beat();
    const stopWakeHint = watchWakeHint(wake, (found) => {
      hint = found;
      hello();
    });

    return () => {
      stopped = true;
      stopWakeHint();
      unsubscribe();
      setCastUplink(null);
      clearTimeout(fallback);
      clearInterval(drift);
      // Closing the socket is what unregisters this TV; the HTTP delete only
      // matters when the receiver came up through the fallback path, and only
      // while there is still a bearer to send it with.
      events.close();
      if (client.hasAuth) {
        client.cast.unregister(id).catch(() => undefined);
      }
    };
  }, [
    signedIn,
    castable,
    client,
    inFront,
    setCastControllers,
    setCastUplink,
    castReport,
    onCastReportChange,
    deviceId,
    wake,
  ]);

  return null;
}
