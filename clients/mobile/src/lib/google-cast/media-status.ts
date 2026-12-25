import type { GoogleCastDevice, GoogleCastMediaStatus, GoogleCastTrack } from '@kromatv/core';
import { z } from 'zod';
import { CastCustomData } from './custom-data';

const Device = z.object({
  deviceId: z.string().nonempty(),
  friendlyName: z.string().nullish(),
  modelName: z.string().nullish(),
  capabilities: z.array(z.string()).nullish(),
});

const Track = z.object({
  id: z.number(),
  type: z.enum(['text', 'audio', 'video']),
  name: z.string().nullish(),
  language: z.string().nullish(),
});

const PlayerState = z.enum(['idle', 'playing', 'paused', 'buffering', 'loading']);

const STATE: Record<z.infer<typeof PlayerState>, GoogleCastMediaStatus['state']> = {
  idle: 'idle',
  playing: 'playing',
  paused: 'paused',
  buffering: 'buffering',
  loading: 'buffering',
};

/** A device the SDK reported, or null for one without an id. */
export function parseDevice(raw: unknown): GoogleCastDevice | null {
  const device = Device.safeParse(raw);
  if (!device.success) {
    return null;
  }
  const { deviceId, friendlyName, modelName } = device.data;
  return { id: deviceId, name: friendlyName || modelName || deviceId, model: modelName || null };
}

function showsVideo(raw: unknown): boolean {
  const device = Device.safeParse(raw);
  return device.success && (device.data.capabilities ?? []).includes('VideoOut');
}

/** The screens in a discovery report, in the SDK's order: a device that
 *  cannot show a film (a speaker, a speaker group) is left out. */
export function parseDevices(raw: unknown): GoogleCastDevice[] {
  const list = z.array(z.unknown()).safeParse(raw);
  if (!list.success) {
    return [];
  }
  return list.data
    .filter(showsVideo)
    .map(parseDevice)
    .filter((device) => device !== null);
}

function trackOf(raw: unknown): GoogleCastTrack | null {
  const track = Track.safeParse(raw);
  if (!track.success) {
    return null;
  }
  const { id, type, name, language } = track.data;
  return { id, kind: type, name: name ?? null, language: language ?? null };
}

function itemIdOf(customData: unknown): string | null {
  const custom = CastCustomData.safeParse(customData);
  return custom.success ? custom.data.itemId : null;
}

const MediaInfo = z.object({
  streamDuration: z
    .number()
    .positive()
    .nullish()
    .catch(null)
    .transform((seconds) => seconds ?? null),
  mediaTracks: z
    .array(z.unknown())
    .nullish()
    .catch(null)
    .transform((tracks) => (tracks ?? []).map(trackOf).filter((track) => track !== null)),
  customData: z.unknown().optional().transform(itemIdOf),
});

type Held = Pick<GoogleCastMediaStatus, 'itemId' | 'durationSec' | 'tracks'>;

const NOTHING_HELD: Held = { itemId: null, durationSec: null, tracks: [] };

const MediaStatus = z.object({
  playerState: PlayerState.nullish()
    .catch(null)
    .transform((state) => STATE[state ?? 'idle']),
  idleReason: z
    .enum(['finished', 'error', 'cancelled', 'interrupted'])
    .nullish()
    .catch(null)
    .transform((reason) => reason ?? null),
  streamPosition: z.number().catch(0),
  activeTrackIds: z
    .array(z.number())
    .nullish()
    .catch(null)
    .transform((ids) => ids ?? []),
  mediaInfo: MediaInfo.nullish()
    .catch(null)
    .transform((info) => info ?? null),
});

function heldOf(info: z.infer<typeof MediaInfo> | null, before: Held | null): Held {
  if (!info) {
    return before ?? NOTHING_HELD;
  }
  return { itemId: info.customData, durationSec: info.streamDuration, tracks: info.mediaTracks };
}

/** A media status the SDK reported, or null when the TV holds no media. A TV
 *  says what it holds once and leaves it out of later reports, the one that
 *  says a title failed among them: those are about what `before` held. */
export function parseMediaStatus(
  raw: unknown,
  before: GoogleCastMediaStatus | null = null,
): GoogleCastMediaStatus | null {
  const status = MediaStatus.safeParse(raw);
  if (!status.success) {
    return null;
  }
  const { playerState, idleReason, streamPosition, activeTrackIds, mediaInfo } = status.data;
  const { itemId, durationSec, tracks } = heldOf(mediaInfo, before);
  return {
    itemId,
    state: playerState,
    idleReason: playerState === 'idle' ? idleReason : null,
    positionSec: streamPosition,
    durationSec,
    tracks,
    activeTrackIds,
  };
}
