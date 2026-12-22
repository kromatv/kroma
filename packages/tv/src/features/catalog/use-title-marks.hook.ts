import type { SubjectId } from '@kromatv/client/media';
import type { ReportSubjectKind } from '@kromatv/client/reports';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import type { IconName } from '@kromatv/ui/kit';
import { useNav } from '#tv/shared/navigation/router';
import { useMyList } from '#tv/shared/providers/mylist.component';
import { useReactions } from '#tv/shared/providers/reactions';
import { useWatched } from '#tv/shared/providers/watched.component';
import type { TitleAction } from '#tv/features/catalog/title-action';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

type Face = readonly [icon: IconName, label: MessageKey];

interface MarkRow {
  id: string;
  marked: Face;
  bare: Face;
}

interface Marks {
  has: (id: SubjectId) => boolean;
  toggle: (id: SubjectId) => void;
}

const LIST: MarkRow = {
  id: 'list',
  marked: ['bookmark-off', 'content.removeFromList'],
  bare: ['bookmark', 'content.addToList'],
};
const WATCHED: MarkRow = {
  id: 'watched',
  marked: ['eye-off', 'content.markUnwatched'],
  bare: ['check', 'content.markWatched'],
};
const REFUSED: MarkRow = {
  id: 'not-interested',
  marked: ['thumb-up', 'content.interestedAgain'],
  bare: ['thumb-down', 'content.notInterested'],
};

function useRefusals(): Marks {
  const reactions = useReactions();
  const has = (id: SubjectId) => reactions.of(id) === 'not-for-me';
  return { has, toggle: (id) => reactions.set(id, has(id) ? null : 'not-for-me') };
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
  const markRow = (row: MarkRow, marks: Marks): TitleAction => {
    const [icon, label] = marks.has(id) ? row.marked : row.bare;
    return { id: row.id, icon, label: t(label), run: () => marks.toggle(id) };
  };
  const report: TitleAction = {
    id: 'report',
    icon: 'flag',
    label: t('report.action'),
    run: () => nav.go('report', { kind: reportKind(title), id, title: name }),
  };
  return {
    list: markRow(LIST, useMyList()),
    watched: markRow(WATCHED, useWatched()),
    refuse: markRow(REFUSED, useRefusals()),
    report,
  };
}
