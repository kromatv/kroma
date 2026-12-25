import { DeviceId } from '@kromatv/client';
import type { CastNowPlaying, CastReceiver, CastState } from '@kromatv/client/cast';
import type { MediaItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import type { GoogleCastDevice, GoogleCastSnapshot } from './bridge';
import type { Playhead } from './casting';
import type { GoogleCastChoice } from './plan';
import { isOnItsWay } from './status';
import { audioChoices, subtitleChoices } from './tracks';

const GOOGLE_CAST_PLATFORM = 'googlecast';

const PREFIX = 'googlecast.';
const DEVICE_ID_MAX = 64;
const CHOOSER = `${PREFIX}browser`;

/** Whether a cast row is a Google Cast device rather than a KROMA TV. */
export function isGoogleCastReceiver(receiver: { platform?: string }): boolean {
  return receiver.platform === GOOGLE_CAST_PLATFORM;
}

/** Whether a row id is a Google Cast one, listed now or not. */
export function isGoogleCastRowId(rowId: string): boolean {
  return rowId.startsWith(PREFIX);
}

/** The row id of a device a phone heard. */
export function googleCastRowId(device: GoogleCastDevice): DeviceId {
  const safe = device.id.replaceAll(/[^A-Za-z0-9._-]/g, '_');
  return DeviceId.parse(`${PREFIX}${safe}`.slice(0, DEVICE_ID_MAX));
}

/** The row a session's device stands on: its own on a phone, the one chooser
 *  row in a browser, which lists no devices. */
export function connectedRowId(snapshot: GoogleCastSnapshot): DeviceId | null {
  const connected = snapshot.connected;
  if (!connected) {
    return null;
  }
  return snapshot.devices.length > 0 ? googleCastRowId(connected) : DeviceId.parse(CHOOSER);
}

/** The device behind a row, or undefined for the chooser row, which asks the
 *  browser to choose. */
export function deviceOfRow(
  snapshot: GoogleCastSnapshot,
  rowId: string,
): GoogleCastDevice | undefined {
  return snapshot.devices.find((device) => googleCastRowId(device) === rowId);
}

/** A title on the TV, or on its way there, and the tracks it plays with. */
export interface GoogleCastShown {
  item: MediaItem;
  choice: GoogleCastChoice;
}

/** What the rows are drawn from. `loading` is true while a LOAD is on its way. */
export interface GoogleCastRowsInput {
  snapshot: GoogleCastSnapshot;
  shown: GoogleCastShown | null;
  playhead: Playhead | null;
  loading: boolean;
  t: Translate;
}

function castState(input: GoogleCastRowsInput): CastState {
  const { media } = input.snapshot;
  return input.loading || !media || isOnItsWay(media) ? 'buffering' : media.state;
}

function nowPlaying(input: GoogleCastRowsInput, shown: GoogleCastShown): CastNowPlaying {
  const { item, choice } = shown;
  return {
    item,
    positionMs: input.playhead?.positionMs ?? 0,
    durationMs: item.durationMs ?? null,
    state: castState(input),
    audioTracks: audioChoices(item, input.t),
    audioIndex: choice.audioIndex,
    subtitles: subtitleChoices(item, input.t),
    subtitleIndex: choice.subtitleIndex ?? undefined,
  };
}

function row(id: DeviceId, name: string): CastReceiver {
  return {
    id,
    name,
    platform: GOOGLE_CAST_PLATFORM,
    username: '',
    network: 'LAN',
    controllers: [],
    asleep: false,
  };
}

function named(name: string | undefined, t: Translate): string {
  return name || t('cast.googleCast');
}

function listed(snapshot: GoogleCastSnapshot, t: Translate): CastReceiver[] {
  if (snapshot.devices.length === 0) {
    return [row(DeviceId.parse(CHOOSER), named(snapshot.connected?.name, t))];
  }
  const connected = snapshot.connected;
  const known = connected && snapshot.devices.some((device) => device.id === connected.id);
  const devices = known || !connected ? snapshot.devices : [...snapshot.devices, connected];
  return devices.map((device) => row(googleCastRowId(device), named(device.name, t)));
}

/** The Google Cast devices as cast rows: none while nothing is in reach, one
 *  chooser row in a browser (named after the device once a session opens),
 *  one row per device on a phone. The row of the session's device carries the
 *  title this sender loaded, with positions in ms of the title. */
export function googleCastRows(input: GoogleCastRowsInput): CastReceiver[] {
  const { snapshot, shown } = input;
  if (!snapshot.available && !snapshot.connected) {
    return [];
  }
  const rows = listed(snapshot, input.t);
  const playingOn = rows.find((r) => r.id === connectedRowId(snapshot));
  if (shown && playingOn) {
    playingOn.nowPlaying = nowPlaying(input, shown);
  }
  return rows;
}
