import { useT } from '@kromatv/module-sdk';
import { Box } from '@kromatv/ui/kit';
import type { Licence } from './api.gen';
import { Note } from './progress-line.component';
import { useDay } from './use-day.hook';

export interface PlusNotesProps {
  licence: Licence;
  /** The licence service could not be asked, so this is the last it said. */
  isStale: boolean;
  isUnpaid: boolean;
}

/** What the administrator should know about the licence, or do something about. */
export function PlusNotes({ licence, isStale, isUnpaid }: Readonly<PlusNotesProps>) {
  const t = useT();
  const standing = useStandingNote(licence);
  const deadline = useDeadlineNote({ licence, isUnpaid });
  if (!(isStale || standing || deadline)) {
    return null;
  }
  return (
    <Box mt={-8}>
      {isStale ? <Note>{t('admin.plusStale')}</Note> : null}
      {standing ? <Note alarming>{standing}</Note> : null}
      {deadline ? <Note alarming>{deadline}</Note> : null}
    </Box>
  );
}

function useStandingNote({ standing, traffic }: Licence): string | null {
  const t = useT();
  const day = useDay();
  const reason = standing.reason ?? '';
  if (standing.state === 'ended') {
    return t('admin.plusEndedHint');
  }
  if (standing.state === 'blocked') {
    return t('admin.plusBlockedHint', { reason });
  }
  switch (standing.why) {
    case 'volume':
      return t('admin.plusSlowedVolume', { date: day(traffic.resetsAt) });
    case 'accounts':
      return t('admin.plusSlowedAccounts');
    case 'operator':
      return t('admin.plusSlowedOperator', { reason });
    default:
      return null;
  }
}

type Due = Pick<PlusNotesProps, 'licence' | 'isUnpaid'>;

function useDeadlineNote({ licence, isUnpaid }: Due): string | null {
  const t = useT();
  const day = useDay();
  const { standing, accounts, endsAt } = licence;
  if (standing.state === 'ended' || standing.state === 'blocked') {
    return null;
  }
  if (isUnpaid && endsAt) {
    return t('admin.plusUnpaid', { date: day(endsAt) });
  }
  return accounts.slowedAt && standing.why !== 'accounts'
    ? t('admin.plusTooManyAccounts', { date: day(accounts.slowedAt) })
    : null;
}
