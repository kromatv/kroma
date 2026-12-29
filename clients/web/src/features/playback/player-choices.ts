import type { PlaybackMode } from '@kromatv/client/playback';
import { pictureBadge, smallerQualities, streamNotice } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { PlayerController } from '@kromatv/ui';
import type { StreamFailure } from '#web/features/playback/engine/stream-failure';
import type { MovieView } from '#web/shared/lib/connection/api';

/** The file's own picture, with what a remux did to it, then the smaller ones the
 * server can make of it. */
export function qualityChoices(
  t: Translate,
  item: MovieView,
  mode: PlaybackMode,
): PlayerController['qualities'] {
  const badge = pictureBadge(item.video);
  const notice = streamNotice(item, mode);
  return [
    {
      id: 'auto',
      label: [t('player.qualityAuto'), badge].filter(Boolean).join(' · '),
      note: notice ? t(notice.messageKey, notice.messageVars) : undefined,
    },
    ...smallerQualities(item).map((id) => ({ id, label: id })),
  ];
}

export function engineChoices(t: Translate): NonNullable<PlayerController['engines']> {
  return [
    { id: 'auto', label: t('playbackEngine.auto') },
    { id: 'direct', label: t('playbackEngine.webview') },
    { id: 'remux', label: t('playbackEngine.remux') },
    { id: 'shaka', label: t('playbackEngine.shaka') },
  ];
}

type FailureCopy = Pick<PlayerController, 'error' | 'errorHint'>;

const FAILURE_COPY: Record<StreamFailure, (t: Translate) => FailureCopy> = {
  denied: (t) => ({ error: t('player.streamDenied'), errorHint: t('player.streamDeniedHint') }),
  missing: (t) => ({ error: t('player.streamMissing'), errorHint: t('player.streamMissingHint') }),
  broken: (t) => ({ error: t('player.cantPlay'), errorHint: t('player.cantPlayHint') }),
};

/** What the stage says of a stream that will not play, and what to do about it. */
export function failureCopy(t: Translate, failure: StreamFailure | null): FailureCopy {
  return failure ? FAILURE_COPY[failure](t) : { error: null, errorHint: null };
}
