import type { SubjectId } from '@kromatv/client/media';
import { TRAILER_LABEL } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { type IconName, Menu } from '@kromatv/ui/kit';
import type { MarkedIds } from '#tv/shared/providers/marked-ids';
import { useWatched } from '#tv/shared/providers/watched.component';
import { useNav } from '#tv/shared/navigation/router';
import type { TrailerTarget } from '#tv/features/catalog/detail/trailer-button.component';
import { useModuleEntries } from '#tv/features/catalog/detail/use-module-entries.hook';
import { usePlayableTrailer } from '#tv/features/catalog/detail/use-playable-trailer.hook';

/** One entry of a title page's More menu. */
export interface MoreEntry {
  key: string;
  icon: IconName;
  label: string;
  onSelect: () => void;
}

/** The title a More menu acts on. `extras` sit between Mark watched and
 * Report; a null one does not apply and is left out. */
export interface MoreTitle {
  id: SubjectId;
  trailer: TrailerTarget;
  extras?: readonly (MoreEntry | null)[];
  onReport: () => void;
}

interface TitleMoreProps extends MoreTitle {
  diameter: number;
  glyph: number;
  onFocus: () => void;
  onBlur: () => void;
  onOpenChange: (open: boolean) => void;
}

function useTrailerEntry({ kind, tmdbId, title }: TrailerTarget): MoreEntry | null {
  const t = useT();
  const nav = useNav();
  const trailer = usePlayableTrailer(kind, tmdbId);
  if (!trailer || tmdbId == null) {
    return null;
  }
  return {
    key: 'trailer',
    icon: 'movie',
    label: t(TRAILER_LABEL[trailer.version]),
    onSelect: () => nav.go('trailer', { kind, tmdbId, title, trailer }),
  };
}

function watchedEntry(t: Translate, watched: MarkedIds, id: SubjectId): MoreEntry {
  const seen = watched.has(id);
  return {
    key: 'watched',
    icon: seen ? 'eye-off' : 'check',
    label: t(seen ? 'content.markUnwatched' : 'content.markWatched'),
    onSelect: () => watched.toggle(id),
  };
}

function useMoreEntries({ id, trailer, extras = [], onReport }: Readonly<MoreTitle>): MoreEntry[] {
  const t = useT();
  const watched = useWatched();
  const trailerEntry = useTrailerEntry(trailer);
  const modules = useModuleEntries(trailer.kind === 'tv' ? 'show' : 'movie', id);
  const report: MoreEntry = {
    key: 'report',
    icon: 'flag',
    label: t('report.action'),
    onSelect: onReport,
  };
  return [trailerEntry, watchedEntry(t, watched, id), ...extras, report, ...modules].filter(
    (entry) => entry !== null,
  );
}

/** A title page's More round: a menu of the title's trailer once the server
 * can play one, Mark watched, the `extras`, Report and what the server's
 * modules add, one item per entry. */
export function TitleMore({
  diameter,
  glyph,
  onFocus,
  onBlur,
  onOpenChange,
  ...title
}: Readonly<TitleMoreProps>) {
  const t = useT();
  const entries = useMoreEntries(title);
  return (
    <Menu.Root label={t('content.moreActions')} onOpenChange={(open) => onOpenChange(open)}>
      <Menu.Trigger
        icon="dots"
        variant="glass"
        diameter={diameter}
        glyph={glyph}
        label={t('content.more')}
        onFocus={onFocus}
        onBlur={onBlur}
      />
      {entries.map((entry) => (
        <Menu.Item key={entry.key} icon={entry.icon} onSelect={entry.onSelect}>
          {entry.label}
        </Menu.Item>
      ))}
    </Menu.Root>
  );
}
