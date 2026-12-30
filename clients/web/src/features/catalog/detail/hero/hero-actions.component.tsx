import type { ItemId, MediaItem, SubjectId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box } from '@kromatv/ui/kit';
import type { ComponentType } from 'react';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import { ListButton } from '#web/features/catalog/detail/hero/list-button.component';
import { MainAction } from '#web/features/catalog/detail/hero/main-action.component';
import { RequestCta } from '#web/features/catalog/detail/hero/request-cta.component';
import { ReportDialog } from '#web/features/catalog/detail/report-dialog.component';
import { TitleMore } from '#web/features/catalog/detail/title-more.component';
import { RateButton } from '#web/features/catalog/detail/title-rate.component';
import { savedTitleId } from '#web/shared/lib/catalog/saved-title-id';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { useWatched } from '#web/shared/lib/providers/watched';

/** What a shell draws beside Play to watch the title's playable item with
 *  other people. `item` is null when the title has nothing to play here. */
export type TogetherAction = ComponentType<{ item: MediaItem | null; title: string }>;

export type HeroActionsProps = Readonly<{
  view: TitleView;
  busy: boolean;
  onPlay: (id: ItemId) => void;
  onRequest: () => void;
  /** Asks for every season that is not here, where there are several. */
  onRequestAll?: () => void;
  together: TogetherAction;
}>;

const reportOf =
  ({ kind, title }: TitleView, subjectId: string) =>
  () =>
    void ReportDialog.call({ subjectKind: kind, subjectId, subjectTitle: title });

function PlayOrRequest({
  view,
  busy,
  onPlay,
  onRequest,
}: Omit<HeroActionsProps, 'together' | 'onRequestAll'>) {
  const t = useT();
  const item = heldTitle(view)?.playable;
  if (!item) {
    return <RequestCta view={view} busy={busy} onRequest={onRequest} />;
  }
  return (
    <MainAction
      icon="player-play-filled"
      label={view.playLabel ?? t('content.play')}
      onPress={() => onPlay(item.id)}
    />
  );
}

type MoreActionsProps = Pick<HeroActionsProps, 'view' | 'onRequestAll'> &
  Readonly<{ savedId: SubjectId | null }>;

function MoreActions({ view, savedId, onRequestAll }: MoreActionsProps) {
  const { isWatched, toggleWatched } = useWatched();
  const held = heldTitle(view);
  return (
    <TitleMore
      view={view}
      localId={held?.id}
      watched={
        savedId ? { on: isWatched(savedId), toggle: () => toggleWatched(savedId) } : undefined
      }
      castItemId={held?.playable.id}
      onRequestAll={onRequestAll}
      onReport={held ? reportOf(view, held.id) : undefined}
    />
  );
}

/** The row of controls under the title: Play or the request, then what else the
 * title offers. */
export function HeroActions({ together: Together, onRequestAll, ...props }: HeroActionsProps) {
  const { view } = props;
  const held = heldTitle(view);
  const savedId = savedTitleId(view.kind, view.localId, view.tmdbId);
  return (
    <Box row wrap align="center" gap={14} w="100%">
      <PlayOrRequest {...props} />
      <Together item={held?.playable ?? null} title={view.title} />
      {savedId ? <ListButton id={savedId} /> : null}
      <RateButton kind={view.kind} localId={held?.id} />
      <MoreActions view={view} savedId={savedId} onRequestAll={onRequestAll} />
    </Box>
  );
}
