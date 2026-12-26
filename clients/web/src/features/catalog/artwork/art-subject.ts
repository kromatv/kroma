import { type ArtKind, ItemId, SeasonId, ShowId, type SubjectId } from '@kromatv/client/media';

const IDS = { item: ItemId, show: ShowId, season: SeasonId } as const;

/** Whose pictures the artwork dialog changes. */
export interface ArtSubject {
  kind: ArtKind;
  id: SubjectId | SeasonId;
}

export const subjectOf = (kind: ArtKind, raw: string): ArtSubject => ({
  kind,
  id: IDS[kind].parse(raw),
});

/** Where the dialog keeps what it reads about `subject`: `all` covers both, so
 * a change to one picture refreshes the other. */
export const artKeys = ({ kind, id }: ArtSubject) => {
  const all = ['chosen-art', kind, id] as const;
  return { all, chosen: [...all, 'chosen'], offers: [...all, 'offers'] } as const;
};
