import { tmdbKindOf } from '@kromatv/client/discovery';
import type { ItemId } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  CONTROL,
  IconButton,
  type IconName,
  Menu,
  type MenuTriggerBind,
  Tooltip,
  useEntryDefaults,
} from '@kromatv/ui/kit';
import { TreatmentsCue } from '#web/features/catalog/detail/treatments-status.component';
import { useFollow } from '#web/features/catalog/detail/use-follow.hook';
import { useModuleEntries } from '#web/features/catalog/detail/use-module-entries.hook';
import { useTitleManage } from '#web/features/catalog/detail/use-title-manage.hook';
import { useTrailer } from '#web/features/catalog/detail/use-trailer.hook';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { useSharePage } from '#web/shared/lib/device/use-share-page.hook';
import { usePlayOnTv } from '#web/shared/ui/cast/play-on-tv.hook';

type Treatments = Parameters<typeof TreatmentsCue>[0]['treatments'];

interface Watched {
  on: boolean;
  toggle: () => void;
}

type Props = Readonly<{
  view: TitleView;
  localId: string | null | undefined;
  watched?: Watched;
  castItemId?: ItemId;
  onRequestAll?: () => void;
  onReport?: () => void;
}>;

const moreTrigger =
  (label: string, diameter: number, treatments: Treatments | null) => (bind: MenuTriggerBind) => (
    <Tooltip label={label}>
      <Box>
        <IconButton
          ref={bind.ref}
          diameter={diameter}
          glyph={20}
          icon="dots"
          label={label}
          expanded={bind.expanded}
          onPress={bind.onPress}
        />
        {treatments ? (
          <Box absolute top={-4} end={-4} pointerEvents="none">
            <TreatmentsCue treatments={treatments} />
          </Box>
        ) : null}
      </Box>
    </Tooltip>
  );

function useEntries({ view, localId }: Props) {
  const trailer = useTrailer(tmdbKindOf(view.kind), view.tmdbId, view.title);
  const follow = useFollow(view.kind, view.tmdbId);
  const seasons = view.seasons
    .filter((one) => one.episodes.length > 0)
    .map((one) => ({ number: one.number, name: one.ownName, overview: one.overview }));
  const manage = useTitleManage(
    localId
      ? {
          kind: view.kind === 'show' ? 'show' : 'item',
          id: localId,
          title: view.title,
          shown: view,
          seasons,
        }
      : null,
  );
  const modules = useModuleEntries(view.kind, localId);
  const sharePage = useSharePage();
  const pages = view.kind === 'show' ? '/shows' : '/movies';
  const share = localId ? () => void sharePage(`${pages}/${localId}`) : null;
  return { trailer, follow, manage, modules, share };
}

type Entries = ReturnType<typeof useEntries> & { playOnTv: (() => Promise<void>) | null };

interface MoreEntry {
  key: string;
  icon: IconName;
  label: string;
  onSelect: () => void;
}

function watchEntries(
  { trailer, playOnTv }: Entries,
  watched: Watched | undefined,
  t: Translate,
): (MoreEntry | null)[] {
  return [
    trailer
      ? { key: 'trailer', icon: 'movie', label: trailer.label, onSelect: trailer.open }
      : null,
    playOnTv
      ? { key: 'cast', icon: 'cast', label: t('cast.title'), onSelect: () => void playOnTv() }
      : null,
    watched
      ? {
          key: 'watched',
          icon: 'check',
          label: t(watched.on ? 'content.markUnwatched' : 'content.markWatched'),
          onSelect: watched.toggle,
        }
      : null,
  ];
}

function careEntries(
  { follow, share }: Entries,
  { onRequestAll, onReport }: Props,
  t: Translate,
): (MoreEntry | null)[] {
  return [
    onRequestAll
      ? {
          key: 'request',
          icon: 'plus',
          label: t('requests.askForAllSeasons'),
          onSelect: onRequestAll,
        }
      : null,
    follow
      ? { key: 'follow', icon: follow.icon, label: follow.label, onSelect: follow.open }
      : null,
    share ? { key: 'share', icon: 'share', label: t('common.share'), onSelect: share } : null,
    onReport
      ? { key: 'report', icon: 'flag', label: t('report.action'), onSelect: onReport }
      : null,
  ];
}

function moreEntries(entries: Entries, props: Props, t: Translate): MoreEntry[] {
  return [
    ...watchEntries(entries, props.watched, t),
    ...careEntries(entries, props, t),
    ...entries.modules,
  ].filter((entry) => entry !== null);
}

/** The hero's More menu: what a title's page offers besides Play, My list and
 * Rate. Its trailer, playing it on a television, marking it watched, asking for
 * the seasons it lacks, following it, sharing its link, reporting a problem, what the server's modules add, and
 * at the end the Manage submenu for the people who look after the library. Each
 * entry is there only when it can do something. */
export function TitleMore(props: Props) {
  const t = useT();
  const entryDefaults = useEntryDefaults();
  const entries: Entries = { ...useEntries(props), playOnTv: usePlayOnTv(props.castItemId) };
  const label = t('content.moreActions');
  const diameter = CONTROL[entryDefaults.size].height;
  return (
    <Menu.Root label={label} align="start">
      <Menu.Trigger render={moreTrigger(label, diameter, entries.manage?.treatments ?? null)} />
      {moreEntries(entries, props, t).map((entry) => (
        <Menu.Item key={entry.key} icon={entry.icon} onSelect={entry.onSelect}>
          {entry.label}
        </Menu.Item>
      ))}
      {entries.manage ? (
        <>
          <Menu.Separator />
          {entries.manage.submenu}
        </>
      ) : null}
    </Menu.Root>
  );
}
