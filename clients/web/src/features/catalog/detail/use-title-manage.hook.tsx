import { hasPermission, type Permission } from '@kromatv/client/accounts';
import { ShowId } from '@kromatv/client/media';
import type { Treatment } from '@kromatv/client/pipeline';
import { seasonLabel, seasonTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { type IconName, Menu } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

import { ArtworkDialog } from '#web/features/catalog/artwork/artwork-dialog.component';
import { RematchDialog } from '#web/features/catalog/rematch/rematch-dialog.component';
import { TitleInfoDialog } from '#web/features/catalog/title-info/title-info-dialog.component';
import type { TitleShown } from '#web/features/catalog/title-info/title-shown';
import { TreatmentsSummary } from '#web/features/catalog/detail/treatments-status.component';
import { useReloadShow } from '#web/features/catalog/detail/use-reload-show.hook';
import { useTreatments } from '#web/features/catalog/detail/use-treatments.hook';
import { useAuth } from '#web/shared/lib/providers/auth';
import { MediaInfoModal } from '#web/shared/ui/media/media-info-modal.component';

type Translate = ReturnType<typeof useT>;

/** A season of a show on disk, with the name and the summary its page shows. */
export type ManagedSeason = Readonly<{
  number: number;
  name: string | null;
  overview: string | null;
}>;

export type ManagedTitle = Readonly<{
  kind: 'item' | 'show';
  id: string;
  title: string;
  shown: TitleShown;
  seasons: readonly ManagedSeason[];
}>;

type Pipeline = Readonly<{ treatments: readonly Treatment[] | null; reprocess: () => void }>;

const POSTER = ['poster'] as const;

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
  tags: [],
  originalLanguage: null,
  runtimeMin: null,
  ageRating: null,
  poster: null,
  backdrop: null,
};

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

type SeasonEdit = (season: ManagedSeason) => void;

type SeasonEdits = Readonly<{ info: SeasonEdit; poster: SeasonEdit }>;

function useSeasonEdits({ kind, id, title }: ManagedTitle): SeasonEdits {
  const t = useT();
  const reloadAfter = useReloadShow(kind === 'show' ? ShowId.parse(id) : null);
  const subject = (season: ManagedSeason) => ({
    kind: 'season' as const,
    id: `${id}:${season.number}`,
    title: `${title} · ${seasonTitle(t, season).title}`,
  });
  const shown = (season: ManagedSeason): TitleShown => ({
    ...NOTHING_SHOWN,
    title: seasonTitle(t, season).title,
    overview: season.overview,
  });
  return {
    info: (season) => {
      const edit = TitleInfoDialog.call({ ...subject(season), shown: shown(season) });
      void reloadAfter(edit);
    },
    poster: (season) => void reloadAfter(ArtworkDialog.call({ ...subject(season), roles: POSTER })),
  };
}

type SeasonMenu = Readonly<{ icon: IconName; label: string; edit: SeasonEdit }>;

function seasonEntries(seasons: readonly ManagedSeason[], menu: SeasonMenu, t: Translate) {
  if (seasons.length === 0) {
    return null;
  }
  return (
    <Menu.Submenu icon={menu.icon} label={menu.label}>
      {seasons.map((season) => (
        <Menu.Item key={season.number} onSelect={() => menu.edit(season)}>
          {seasonLabel(t, season)}
        </Menu.Item>
      ))}
    </Menu.Submenu>
  );
}

type Follow = Readonly<{ refresh: () => void; editSeason: SeasonEdits }>;

function libraryEntries(props: ManagedTitle, follow: Follow, t: Translate) {
  const { kind, id, title, shown, seasons } = props;
  const { info, poster } = follow.editSeason;
  return (
    <>
      <Menu.Item
        icon="pencil"
        onSelect={() => void TitleInfoDialog.call({ kind, id, title, shown })}
      >
        {t('titleInfo.action')}
      </Menu.Item>
      {seasonEntries(
        seasons,
        { icon: 'pencil', label: t('titleInfo.seasonAction'), edit: info },
        t,
      )}
      <Menu.Item icon="photo" onSelect={() => void ArtworkDialog.call({ kind, id, title, shown })}>
        {t('artwork.action')}
      </Menu.Item>
      {seasonEntries(
        seasons,
        { icon: 'library-photo', label: t('artwork.seasonAction'), edit: poster },
        t,
      )}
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
  editSeason: SeasonEdits;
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
 * library: its text, its artwork, each season's name, summary and poster on a
 * show and its match (`library.manage`), then how far the pipeline has come
 * with it, a reprocess and a film's media details (`settings.manage`), with the
 * treatments the menu's button reads its cue from. Null for anyone else, and
 * for a title not on disk. */
export function useTitleManage(title: ManagedTitle | null): TitleManage | null {
  const t = useT();
  const { admin, library } = usePermits();
  const props = title ?? NO_TITLE;
  const pipeline = useTreatments({
    kind: props.kind,
    id: props.id,
    enabled: admin && title !== null,
  });
  const editSeason = useSeasonEdits(props);
  if (!title || (!admin && !library)) {
    return null;
  }
  return {
    treatments: pipeline.treatments,
    submenu: manageSubmenu(title, { permits: { admin, library }, pipeline, editSeason }, t),
  };
}
