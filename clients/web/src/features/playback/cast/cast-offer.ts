import type { AirPlay } from '#web/features/playback/cast/use-airplay.hook';
import type { AirPlayChoice } from '#web/shared/ui/cast/airplay-row.component';

/** What the player's one cast button offers: shown while a receiver or an
 *  AirPlay screen is in reach, with AirPlay among its choices only then. */
export function castOffer(
  receivers: Readonly<{ available: boolean }>,
  airPlay: AirPlay,
): { cast: boolean; airPlay: AirPlayChoice | null } {
  return {
    cast: receivers.available || airPlay.available,
    airPlay: airPlay.available ? airPlay : null,
  };
}
