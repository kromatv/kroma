import type { SubjectId } from '@kromatv/client/media';
import type { ReportSubjectKind } from '@kromatv/client/reports';
import { useT } from '@kromatv/ui';
import { useNav } from '#tv/shared/navigation/router';
import { useMyList } from '#tv/shared/providers/mylist.component';
import { useReactions } from '#tv/shared/providers/reactions';
import { useWatched } from '#tv/shared/providers/watched.component';
import type { TitleAction } from '#tv/features/catalog/title-action';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

function useListed(id: SubjectId): TitleAction {
  const t = useT();
  const myList = useMyList();
  const listed = myList.has(id);
  return {
    id: 'list',
    icon: listed ? 'bookmark-off' : 'bookmark',
    label: t(listed ? 'content.removeFromList' : 'content.addToList'),
    run: () => myList.toggle(id),
  };
}

function useSeen(id: SubjectId): TitleAction {
  const t = useT();
  const watched = useWatched();
  const seen = watched.has(id);
  return {
    id: 'watched',
    icon: seen ? 'eye-off' : 'check',
    label: t(seen ? 'content.markUnwatched' : 'content.markWatched'),
    run: () => watched.toggle(id),
  };
}

function useRefusal(id: SubjectId): TitleAction {
  const t = useT();
  const reactions = useReactions();
  const refused = reactions.of(id) === 'not-for-me';
  return {
    id: 'not-interested',
    icon: refused ? 'thumb-up' : 'thumb-down',
    label: t(refused ? 'content.interestedAgain' : 'content.notInterested'),
    run: () => reactions.set(id, refused ? null : 'not-for-me'),
  };
}

function reportKind(title: HeldTitle): ReportSubjectKind {
  if (title.kind === 'show') {
    return 'show';
  }
  return title.item.kind === 'episode' ? 'episode' : 'movie';
}

/** What the viewer says of a title from its menu: kept, seen, not for them, or
 * broken. */
export function useTitleMarks(title: HeldTitle) {
  const t = useT();
  const nav = useNav();
  const { id, title: name } = title.item;
  const report: TitleAction = {
    id: 'report',
    icon: 'flag',
    label: t('report.action'),
    run: () => nav.go('report', { kind: reportKind(title), id, title: name }),
  };
  return { list: useListed(id), watched: useSeen(id), refuse: useRefusal(id), report };
}
