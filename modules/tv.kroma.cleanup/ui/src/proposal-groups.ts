import type { Proposal } from './api.gen';
import { groupRows, type RowGroup, total } from './rows';

/** A film, or every episode of one show the rules match. */
export interface ProposalGroup extends RowGroup<Proposal> {
  frees: number;
  held: number;
  lastPlayed: number;
}

export function freedBy(proposals: readonly Proposal[]): number {
  return total(proposals, ({ frees }) => frees);
}

/** What `proposals` take on the disk that removing them does not give back,
 *  because a download shares it. */
export function heldBy(proposals: readonly Proposal[]): number {
  return total(proposals, ({ size, frees }) => size - frees);
}

function measured(group: RowGroup<Proposal>): ProposalGroup {
  return {
    ...group,
    frees: freedBy(group.rows),
    held: heldBy(group.rows),
    lastPlayed: Math.max(...group.rows.map(({ lastPlayed }) => lastPlayed)),
  };
}

function biggestFirst(a: ProposalGroup, b: ProposalGroup): number {
  return b.frees - a.frees || a.head.title.title.localeCompare(b.head.title.title);
}

/** One group a film and one a show, what frees the most first. */
export function proposalGroups(proposals: readonly Proposal[]): ProposalGroup[] {
  return groupRows(proposals, ({ title }) => title.show ?? title.item)
    .map(measured)
    .sort(biggestFirst);
}

/** The episodes of one show by season, in order. */
export function bySeason(episodes: readonly Proposal[]): RowGroup<Proposal>[] {
  return groupRows(episodes, ({ title }) => String(title.season ?? 0));
}
