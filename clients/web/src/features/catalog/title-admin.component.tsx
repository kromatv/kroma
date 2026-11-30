import { FollowState } from '#web/features/catalog/follow-state.component';
import { TitleActions } from '#web/features/catalog/title-actions.component';
import type { TitleView } from '#web/shared/lib/title-view';

type Props = Readonly<{ view: TitleView; localId: string | null | undefined }>;

/** The end of a title's hero action row: following the title, then the Manage
 * menu once the title is on disk, with a poster entry for each season that has
 * episodes there. */
export function TitleAdmin({ view, localId }: Props) {
  const seasons = view.seasons.filter((one) => one.episodes.length > 0).map((one) => one.number);
  return (
    <>
      <FollowState kind={view.kind} tmdbId={view.tmdbId} />
      {localId ? (
        <TitleActions
          kind={view.kind === 'show' ? 'show' : 'item'}
          id={localId}
          title={view.title}
          shown={view}
          seasons={seasons}
        />
      ) : null}
    </>
  );
}
