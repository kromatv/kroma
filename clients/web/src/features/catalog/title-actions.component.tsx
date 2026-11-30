import { hasPermission, type Permission } from '@kromatv/client/accounts';
import { ShowId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Button, Menu, type MenuTriggerBind } from '@kromatv/ui/kit';

import { ArtworkDialog } from '#web/features/catalog/artwork-dialog.component';
import { RematchDialog } from '#web/features/catalog/rematch-dialog.component';
import { TitleInfoDialog } from '#web/features/catalog/title-info-dialog.component';
import type { TitleShown } from '#web/features/catalog/title-shown';
import { useReloadShow } from '#web/features/catalog/use-reload-show.hook';
import { useAuth } from '#web/shared/lib/auth';
import { MediaInfoModal } from '#web/shared/ui/media-info-modal.component';

type Translate = ReturnType<typeof useT>;

type Props = Readonly<{
  kind: 'item' | 'show';
  id: string;
  title: string;
  shown: TitleShown;
  seasons: readonly number[];
  onChanged: () => void;
}>;

const POSTER = ['poster'] as const;

function usePermits(kind: Props['kind']) {
  const { user } = useAuth();
  const can = (permission: Permission) => (user ? hasPermission(user, permission) : false);
  return { library: can('library.manage'), details: kind === 'item' && can('settings.manage') };
}

async function rematch({ kind, id, title, onChanged }: Props) {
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

const manageTrigger = (label: string) => (bind: MenuTriggerBind) => (
  <Button
    ref={bind.ref}
    variant="glass"
    size="sm"
    icon="adjustments-horizontal"
    iconRight="chevron-down"
    label={label}
    expanded={bind.expanded}
    onPress={bind.onPress}
  />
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

function libraryEntries(props: Props, editSeason: (season: number) => void, t: Translate) {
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
      {seasonEntries(seasons, editSeason, t)}
      <Menu.Item icon="wand" onSelect={() => void rematch(props)}>
        {t('rematch.action')}
      </Menu.Item>
    </>
  );
}

function detailsEntry({ id, title }: Props, t: Translate) {
  return (
    <Menu.Item icon="file-info" onSelect={() => void MediaInfoModal.call({ id, title })}>
      {t('mediaInfo.action')}
    </Menu.Item>
  );
}

/** The menu on a title's page for the people who look after the library: its
 * text, its artwork, each season's poster on a show, its match and, for a film,
 * its media details. Each entry shows for the permission it needs, and
 * `onChanged` runs once a new match is applied. */
export function TitleActions(props: Props) {
  const t = useT();
  const { library, details } = usePermits(props.kind);
  const editSeason = useSeasonPoster(props);
  if (!library && !details) {
    return null;
  }
  return (
    <Menu.Root label={t('common.manage')} align="start">
      <Menu.Trigger render={manageTrigger(t('common.manage'))} />
      {library ? libraryEntries(props, editSeason, t) : null}
      {library && details ? <Menu.Separator /> : null}
      {details ? detailsEntry(props, t) : null}
    </Menu.Root>
  );
}
