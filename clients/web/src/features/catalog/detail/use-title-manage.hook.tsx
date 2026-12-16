import { hasPermission, type Permission } from '@kromatv/client/accounts';
import { ShowId } from '@kromatv/client/media';
import type { Treatment } from '@kromatv/client/pipeline';
import { useT } from '@kromatv/ui';
import { Menu } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

import { ArtworkDialog } from '#web/features/catalog/artwork/artwork-dialog.component';
import { RematchDialog } from '#web/features/catalog/rematch/rematch-dialog.component';
import { TitleInfoDialog } from '#web/features/catalog/title-info/title-info-dialog.component';
import type { TitleShown } from '#web/features/catalog/title-info/title-shown';
import { TreatmentsSummary } from '#web/features/catalog/detail/treatments-status.component';
import { useReloadShow } from '#web/features/catalog/detail/use-reload-show.hook';
import { useTreatments } from '#web/features/catalog/detail/use-treatments.hook';
import { useAuth } from '#web/shared/lib/auth';
import { MediaInfoModal } from '#web/shared/ui/media-info-modal.component';

type Translate = ReturnType<typeof useT>;

export type ManagedTitle = Readonly<{
  kind: 'item' | 'show';
  id: string;
  title: string;
  shown: TitleShown;
  seasons: readonly number[];
}>;

type Pipeline = Readonly<{ treatments: readonly Treatment[] | null; reprocess: () => void }>;

const POSTER = ['poster'] as const;

function usePermits() {
  const { user } = useAuth();
  const can = (permission: Permission) => (user ? hasPermission(user, permission) : false);
  return { admin: can('settings.manage'), library: can('library.manage') };
}

async function rematch({ kind, id, title }: ManagedTitle, onChanged: () => void) {
  const outcome = await RematchDialog.call({
    kind: kind === 'show' ? 'show' : 'movie',
    id,
    title,
  });
  if (outcome === 'applied') {
    onChanged();
  }
  if (outcome === 'edit') {
    await TitleInfoDialog.call({ kind, id, title });
  }
}

function useSeasonPoster({ kind, id, title }: ManagedTitle) {
  const t = useT();
  const reloadAfter = useReloadShow(kind === 'show' ? ShowId.parse(id) : null);
  return (season: number) => {
    const name = t('content.season', { number: season });
    const edit = ArtworkDialog.call({
      kind: 'season',
      id: `${id}:${season}`,
      title: `${title} · ${name}`,
      roles: POSTER,
    });
    void reloadAfter(edit);
  };
}

function seasonEntries(seasons: readonly number[], edit: (season: number) => void, t: Translate) {
  if (seasons.length === 0) {
    return null;
  }
  return (
    <Menu.Submenu icon="library-photo" label={t('artwork.seasonAction')}>
      {seasons.map((season) => (
        <Menu.Item key={season} onSelect={() => edit(season)}>
          {t('content.season', { number: season })}
        </Menu.Item>
      ))}
    </Menu.Submenu>
  );
}

type Follow = Readonly<{ refresh: () => void; editSeason: (season: number) => void }>;

function libraryEntries(props: ManagedTitle, follow: Follow, t: Translate) {
  const { kind, id, title, shown, seasons } = props;
  return (
    <>
      <Menu.Item
        icon="pencil"
        onSelect={() => void TitleInfoDialog.call({ kind, id, title, shown })}
      >
        {t('titleInfo.action')}
      </Menu.Item>
      <Menu.Item icon="photo" onSelect={() => void ArtworkDialog.call({ kind, id, title, shown })}>
        {t('artwork.action')}
      </Menu.Item>
      {seasonEntries(seasons, follow.editSeason, t)}
      <Menu.Item icon="wand" onSelect={() => void rematch(props, follow.refresh)}>
        {t('rematch.action')}
      </Menu.Item>
    </>
  );
}

function pipelineEntries({ kind, id, title }: ManagedTitle, pipeline: Pipeline, t: Translate) {
  return (
    <>
      {pipeline.treatments ? (
        <Menu.Header>
          <TreatmentsSummary treatments={pipeline.treatments} />
        </Menu.Header>
      ) : null}
      <Menu.Item icon="refresh" onSelect={pipeline.reprocess}>
        {t('pipeline.reprocessBtn')}
      </Menu.Item>
      {kind === 'item' ? (
        <Menu.Item icon="file-info" onSelect={() => void MediaInfoModal.call({ id, title })}>
          {t('mediaInfo.action')}
        </Menu.Item>
      ) : null}
    </>
  );
}

const NOTHING_SHOWN: TitleShown = {
  title: '',
  originalTitle: null,
  tagline: null,
  year: null,
  overview: null,
  genres: [],
  directors: [],
  cast: [],
  studios: [],
  countries: [],
  originalLanguage: null,
  runtimeMin: null,
  ageRating: null,
  poster: null,
  backdrop: null,
};

const NO_TITLE: ManagedTitle = {
  kind: 'item',
  id: '',
  title: '',
  shown: NOTHING_SHOWN,
  seasons: [],
};

type Manage = Readonly<{
  permits: Readonly<{ admin: boolean; library: boolean }>;
  pipeline: ReturnType<typeof useTreatments>;
  editSeason: (season: number) => void;
}>;

function manageSubmenu(
  props: ManagedTitle,
  { permits, pipeline, editSeason }: Manage,
  t: Translate,
) {
  const { admin, library } = permits;
  return (
    <Menu.Submenu icon="adjustments-horizontal" label={t('common.manage')}>
      {library ? libraryEntries(props, { refresh: pipeline.refresh, editSeason }, t) : null}
      {admin && library ? <Menu.Separator /> : null}
      {admin ? pipelineEntries(props, pipeline, t) : null}
    </Menu.Submenu>
  );
}

interface TitleManage {
  treatments: readonly Treatment[] | null;
  submenu: ReactNode;
}

/** The Manage submenu of a title's More menu, for the people who look after the
 * library: its text, its artwork, each season's poster on a show and its match
 * (`library.manage`), then how far the pipeline has come with it, a reprocess
 * and a film's media details (`settings.manage`), with the treatments the menu's
 * button reads its cue from. Null for anyone else, and for a title not on disk. */
export function useTitleManage(title: ManagedTitle | null): TitleManage | null {
  const t = useT();
  const { admin, library } = usePermits();
  const props = title ?? NO_TITLE;
  const pipeline = useTreatments({
    kind: props.kind,
    id: props.id,
    enabled: admin && title !== null,
  });
  const editSeason = useSeasonPoster(props);
  if (!title || (!admin && !library)) {
    return null;
  }
  return {
    treatments: pipeline.treatments,
    submenu: manageSubmenu(title, { permits: { admin, library }, pipeline, editSeason }, t),
  };
}
