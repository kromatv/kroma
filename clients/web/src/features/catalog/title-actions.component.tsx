import { hasPermission, type Permission } from '@kromatv/client/accounts';
import { ShowId } from '@kromatv/client/media';
import type { Treatment } from '@kromatv/client/pipeline';
import { useT } from '@kromatv/ui';
import { Button, Menu, type MenuTriggerBind } from '@kromatv/ui/kit';

import { ArtworkDialog } from '#web/features/catalog/artwork-dialog.component';
import { RematchDialog } from '#web/features/catalog/rematch-dialog.component';
import { TitleInfoDialog } from '#web/features/catalog/title-info-dialog.component';
import type { TitleShown } from '#web/features/catalog/title-shown';
import {
  TreatmentsCue,
  TreatmentsSummary,
} from '#web/features/catalog/treatments-status.component';
import { useReloadShow } from '#web/features/catalog/use-reload-show.hook';
import { useTreatments } from '#web/features/catalog/use-treatments.hook';
import { useAuth } from '#web/shared/lib/auth';
import { MediaInfoModal } from '#web/shared/ui/media-info-modal.component';

type Translate = ReturnType<typeof useT>;

type Props = Readonly<{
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

async function rematch({ kind, id, title }: Props, onChanged: () => void) {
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

function useSeasonPoster({ kind, id, title }: Props) {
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

const manageTrigger =
  (label: string, treatments: readonly Treatment[] | null) => (bind: MenuTriggerBind) => (
    <Button
      ref={bind.ref}
      variant="glass"
      icon="adjustments-horizontal"
      iconRight="chevron-down"
      label={label}
      expanded={bind.expanded}
      onPress={bind.onPress}
    >
      {treatments ? <TreatmentsCue treatments={treatments} /> : null}
    </Button>
  );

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

function libraryEntries(props: Props, follow: Follow, t: Translate) {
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

function pipelineEntries({ kind, id, title }: Props, pipeline: Pipeline, t: Translate) {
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

/** The menu in a title's hero for the people who look after the library: its
 * text, its artwork, each season's poster on a show and its match
 * (`library.manage`), then how far the pipeline has come with it, a reprocess
 * and a film's media details (`settings.manage`). Its button wears a glyph while
 * a treatment is under way or has failed. Nothing for anyone else. */
export function TitleActions(props: Props) {
  const t = useT();
  const { admin, library } = usePermits();
  const pipeline = useTreatments({ kind: props.kind, id: props.id, enabled: admin });
  const editSeason = useSeasonPoster(props);
  if (!admin && !library) {
    return null;
  }
  return (
    <Menu.Root label={t('common.manage')} align="start">
      <Menu.Trigger render={manageTrigger(t('common.manage'), pipeline.treatments)} />
      {library ? libraryEntries(props, { refresh: pipeline.refresh, editSeason }, t) : null}
      {admin && library ? <Menu.Separator /> : null}
      {admin ? pipelineEntries(props, pipeline, t) : null}
    </Menu.Root>
  );
}
