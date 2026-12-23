import { langName } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { PlayerAudioTrack } from '#ui/components/organisms/player/media-types';

/** The track's own title, else its language in the viewer's locale. */
export function audioTrackName(t: Translate, track: PlayerAudioTrack): string {
  return track.title?.trim() || langName(t, track.language) || t('player.langUnknown');
}
