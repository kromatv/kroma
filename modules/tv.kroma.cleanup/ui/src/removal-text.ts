import type { ModuleTranslate } from '@kromatv/module-sdk';
import type { Removal } from './api.gen';
import { groupRows, type RowGroup } from './rows';

const MS_A_DAY = 24 * 60 * 60 * 1000;

/** Where a removal stands, as a reader sees it: `waiting` can still go back,
 *  `outOfReach` once its bin can be read again, `deleted` has left the bin. */
export type Stage =
  | 'underWay'
  | 'waiting'
  | 'outOfReach'
  | 'deleted'
  | 'stayed'
  | 'failed'
  | 'back';

const STAGE = {
  queued: 'underWay',
  removing: 'underWay',
  returning: 'underWay',
  removed: 'deleted',
  stayed: 'stayed',
  failed: 'failed',
  back: 'back',
} as const satisfies Record<Removal['state'], Stage>;

export function stageOf({
  state,
  leavesAt,
  leftIn,
}: Readonly<Pick<Removal, 'state' | 'leavesAt' | 'leftIn'>>): Stage {
  if (leftIn) {
    return 'outOfReach';
  }
  return leavesAt ? 'waiting' : STAGE[state];
}

export function isUnderWay(removal: Readonly<Pick<Removal, 'state'>>): boolean {
  return STAGE[removal.state] === 'underWay';
}

/** One group a film, and one a show for the episodes confirmed together that
 *  ended the same way. */
export function removalGroups(removals: readonly Removal[]): RowGroup<Removal>[] {
  return groupRows(removals, (removal) =>
    [
      removal.title.show ?? removal.title.item,
      removal.askedAt,
      stageOf(removal),
      removal.reason ?? '',
    ].join(':'),
  );
}

/** How long a removed title can still be put back, at least a day. */
export function timeLeft(t: ModuleTranslate, leavesAt: number, now = Date.now()): string {
  return t('cleanup.daysLeft', { count: Math.max(1, Math.ceil((leavesAt - now) / MS_A_DAY)) });
}

/** Why a removal ended the way it did, or how long it can still be undone. */
export function outcomeOf(
  t: ModuleTranslate,
  removal: Readonly<Pick<Removal, 'state' | 'reason' | 'leavesAt' | 'leftIn'>>,
): string {
  const { reason, leavesAt, leftIn } = removal;
  if (leftIn) {
    return t('cleanup.leftIn', { folder: leftIn });
  }
  if (reason) {
    return t(`cleanup.reason.${reason}`);
  }
  return leavesAt ? timeLeft(t, leavesAt) : stayedText(t, removal);
}

function stayedText(t: ModuleTranslate, { state }: Readonly<Pick<Removal, 'state'>>): string {
  return state === 'stayed' ? t('cleanup.reason.stayed') : '';
}
