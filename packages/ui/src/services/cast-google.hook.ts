import type { DeviceId, KromaClient } from '@kromatv/client';
import type { CastCommand, CastReceiver } from '@kromatv/client/cast';
import type { ItemId } from '@kromatv/client/media';
import { type GoogleCastBridge, GoogleCastSession } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { webWindow } from '#ui/lib/dom/dom';
import type { CastFailure } from './cast-context';
import { useTDefault } from './i18n';

interface GoogleCastInput {
  bridge: GoogleCastBridge | undefined;
  client: KromaClient | null;
  enabled: boolean;
  onFailure: (failure: CastFailure) => void;
  onRest: () => void;
  /** The title this device had put on a TV when it was last closed. */
  mine: () => string | null;
}

interface GoogleCastActions {
  position: () => number;
  connect: (receiverId: DeviceId) => Promise<boolean>;
  playOn: (receiverId: DeviceId, itemId: ItemId, startMs: number) => Promise<CastFailure | null>;
  send: (command: CastCommand) => Promise<CastFailure | null>;
}

/** The Google Cast rows a provider lists beside its KROMA TVs, the row a
 *  session is open with, the title this device put on it, and what can be done
 *  to them. The actions keep
 *  their identity while the rows move. */
export interface GoogleCast extends GoogleCastActions {
  receivers: CastReceiver[];
  connected: DeviceId | null;
  title: ItemId | null;
}

const NONE: CastReceiver[] = [];

const OFF: GoogleCastActions = {
  position: () => 0,
  connect: () => Promise.resolve(false),
  playOn: () => Promise.resolve<CastFailure>('cast.failed'),
  send: () => Promise.resolve<CastFailure>('cast.failed'),
};

interface SessionStore {
  subscribe: (listener: () => void) => () => void;
  receivers: () => CastReceiver[];
  connectedRow: () => DeviceId | null;
  title: () => ItemId | null;
  relabel: (t: Translate) => void;
}

const noRows = () => NONE;
const none = () => null;

const CLOSED: SessionStore = {
  subscribe: () => () => undefined,
  receivers: noRows,
  connectedRow: none,
  title: none,
  relabel: () => undefined,
};

function onThisPage(url: string): string {
  const page = webWindow()?.location.href;
  return page ? new URL(url, page).href : url;
}

function actionsOf(session: GoogleCastSession | null): GoogleCastActions {
  if (!session) {
    return OFF;
  }
  return {
    position: session.position,
    connect: (receiverId) => session.connect(receiverId),
    playOn: (receiverId, itemId, startMs) => session.play(receiverId, itemId, startMs),
    send: (command) => session.send(command),
  };
}

function openSession(input: GoogleCastInput, t: Translate): GoogleCastSession | null {
  const { bridge, client, enabled, ...hears } = input;
  if (!bridge || !client || !enabled) {
    return null;
  }
  return new GoogleCastSession({ bridge, client, t, absolute: onThisPage, ...hears });
}

/** One Google Cast session for as long as the bridge, the client and the
 *  sign-in last, listening to the bridge only while it is rendered. */
export function useGoogleCast(input: GoogleCastInput): GoogleCast {
  const { bridge, client, enabled, onFailure, onRest, mine } = input;
  const t = useTDefault();
  const [firstT] = useState(() => t);
  const session = useMemo(
    () => openSession({ bridge, client, enabled, onFailure, onRest, mine }, firstT),
    [bridge, client, enabled, firstT, onFailure, onRest, mine],
  );
  const store: SessionStore = session ?? CLOSED;
  useEffect(() => {
    store.relabel(t);
  }, [store, t]);
  const receivers = useSyncExternalStore(store.subscribe, store.receivers, noRows);
  const connected = useSyncExternalStore(store.subscribe, store.connectedRow, none);
  const title = useSyncExternalStore(store.subscribe, store.title, none);
  const actions = actionsOf(session);
  return { ...actions, receivers, connected, title };
}
