import type { HeldTitle } from '@kromatv/app';
import type { MediaItem, SubjectId } from '@kromatv/client/media';
import type { ReportSubjectKind } from '@kromatv/client/reports';

/** What a long press names on the phone: a tile of the app's shared rows, or
 *  an episode on its show's page. */
export type MenuTitle = HeldTitle | { kind: 'episode'; item: MediaItem };

/** What the quick actions of a title act on, and its name. */
export interface Subject {
  id: SubjectId;
  name: string;
  kind: ReportSubjectKind;
}

/** The film, the show or the episode a held tile stands for. */
export function subjectOf(title: MenuTitle): Subject {
  if (title.kind === 'movie' || title.kind === 'show') {
    return { id: title.id, name: title.name, kind: title.kind };
  }
  const { item } = title;
  const kind = item.kind === 'episode' ? 'episode' : 'movie';
  return { id: item.id, name: item.metadata?.title ?? item.title, kind };
}
