import type { RoomSession } from '@kromatv/core';
import type { ItemId } from '@kromatv/client/media';
import { type PlayerFlags, useCast, WEB_FLAGS } from '@kromatv/ui';
import { useMemo } from 'react';
import { castOffer } from '#web/features/playback/cast/cast-offer';
import { type AirPlay, useAirPlay } from '#web/features/playback/cast/use-airplay.hook';
import type { WebController } from '#web/features/playback/controller/use-web-controller.hook';
import { useCastFromPlayer } from '#web/shared/ui/cast/cast-from-player.hook';

export interface PlayerCastOptions extends Pick<WebController, 'videoRef' | 'surfaceKey' | 'pb'> {
  itemId: ItemId;
  session: RoomSession | null;
  onClose: () => void;
}

export interface PlayerCast {
  airplay: AirPlay;
  /** The chrome of the web, with the cast button while a screen is in reach. */
  flags: PlayerFlags;
  castHere: () => Promise<void>;
}

/** The player's way to another screen: a receiver, or AirPlay where there is one. */
export function usePlayerCast(options: PlayerCastOptions): PlayerCast {
  const { itemId, videoRef, surfaceKey, pb, session, onClose } = options;
  const cast = useCast();
  const airplay = useAirPlay(videoRef, { key: surfaceKey, native: pb.nativeSource });
  const offer = castOffer(cast, airplay);
  const flags = useMemo(() => ({ ...WEB_FLAGS, cast: offer.cast }), [offer.cast]);
  const castHere = useCastFromPlayer(itemId, {
    session,
    positionMs: () => Math.round(pb.getPosition() * 1000),
    onClose,
    airPlay: offer.airPlay,
  });
  return { airplay, flags, castHere };
}
