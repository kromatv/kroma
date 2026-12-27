import type { CastReceiver } from '@kromatv/client/cast';
import { continueLabel } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { LiveActivity } from '@kromatv/widgets/activities';
import { DOT } from '#mobile/components/downloads/dot';

/** What the Live Activity of the remote says of `receiver`, `positionMs` into its
 *  title, or null for a TV that plays nothing. */
export function remoteMoment(
  { name, nowPlaying }: CastReceiver,
  positionMs: number,
  t: Translate,
): LiveActivity | null {
  if (!nowPlaying) {
    return null;
  }
  const { title, detail } = continueLabel(nowPlaying.item);
  const total = (nowPlaying.durationMs ?? 0) / 1000;
  const resting = nowPlaying.state === 'paused';
  return {
    kind: 'remote',
    href: 'kroma://cast',
    labels: {
      pause: t('player.pause'),
      resume: t('player.play'),
      back: t('player.back10'),
      forward: t('player.fwd10'),
      stop: t('cast.stop'),
    },
    title,
    detail: detail ? `${detail}${DOT}${name}` : t('cast.playingOn', { device: name }),
    elapsed: positionMs / 1000,
    total,
    runs: !resting && total > 0,
    resting,
  };
}
