import { type GoogleCastMediaStatus, type GoogleCastTrack, readNote } from '@kromatv/core';
import { z } from 'zod';
import { type CastSdk, MediaData, type SdkMedia } from './cast-sdk';

type MediaVocabulary = CastSdk['chrome']['media'];
type State = GoogleCastMediaStatus['state'];
type IdleReason = GoogleCastMediaStatus['idleReason'];

function stateOf(words: MediaVocabulary, playerState: string): State {
  const states = new Map<string, State>([
    [words.PlayerState.IDLE, 'idle'],
    [words.PlayerState.PLAYING, 'playing'],
    [words.PlayerState.PAUSED, 'paused'],
  ]);
  return states.get(playerState) ?? 'buffering';
}

function idleReasonOf(words: MediaVocabulary, reason: string | null | undefined): IdleReason {
  const reasons = new Map<string, NonNullable<IdleReason>>([
    [words.IdleReason.FINISHED, 'finished'],
    [words.IdleReason.ERROR, 'error'],
    [words.IdleReason.CANCELLED, 'cancelled'],
    [words.IdleReason.INTERRUPTED, 'interrupted'],
  ]);
  return reasons.get(reason ?? '') ?? null;
}

function kindOf(words: MediaVocabulary, type: string): GoogleCastTrack['kind'] {
  if (type === words.TrackType.AUDIO) {
    return 'audio';
  }
  return type === words.TrackType.VIDEO ? 'video' : 'text';
}

type Track = NonNullable<NonNullable<z.infer<typeof MediaData>['media']>['tracks']>[number];

function trackOf(words: MediaVocabulary, track: Track): GoogleCastTrack {
  return {
    id: track.trackId,
    kind: kindOf(words, track.type),
    name: track.name ?? null,
    language: track.language ?? null,
  };
}

function positionOf(media: SdkMedia, reported: number): number {
  return z.number().catch(reported).parse(media.getEstimatedTime());
}

type Held = Pick<GoogleCastMediaStatus, 'itemId' | 'note' | 'durationSec' | 'tracks'>;

function heldOf(
  words: MediaVocabulary,
  info: z.infer<typeof MediaData>['media'],
  itemOf: (contentId: string) => string | null,
): Held {
  if (!info) {
    return { itemId: null, note: null, durationSec: null, tracks: [] };
  }
  const { itemId, note } = readNote(info.customData);
  return {
    itemId: itemId ?? itemOf(info.contentId),
    note,
    durationSec: info.duration ?? null,
    tracks: (info.tracks ?? []).map((track) => trackOf(words, track)),
  };
}

/** What the TV last said about `media`, in the bridge's words. `itemOf` names
 *  the title a URL this sender loaded belongs to, for a TV that does not echo
 *  the load's `customData`. Null when the SDK's object is not shaped as
 *  documented. */
export function mediaStatusOf(
  words: MediaVocabulary,
  media: SdkMedia,
  itemOf: (contentId: string) => string | null,
): GoogleCastMediaStatus | null {
  const parsed = MediaData.safeParse(media);
  if (!parsed.success) {
    return null;
  }
  const { playerState, idleReason, currentTime, activeTrackIds } = parsed.data;
  const state = stateOf(words, playerState);
  return {
    ...heldOf(words, parsed.data.media, itemOf),
    state,
    idleReason: state === 'idle' ? idleReasonOf(words, idleReason) : null,
    positionSec: positionOf(media, currentTime),
    activeTrackIds: activeTrackIds ?? [],
  };
}
