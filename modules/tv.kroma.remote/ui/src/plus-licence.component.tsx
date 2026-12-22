import { useFormat, useT } from '@kromatv/module-sdk';
import { Badge, Box, Row, Text } from '@kromatv/ui/kit';
import type { Licence, LicenceState } from './api.gen';
import { PlusMeter } from './plus-meter.component';
import { PlusNotes, type PlusNotesProps } from './plus-notes.component';
import { useDay } from './use-day.hook';

const STATE = {
  active: { tone: 'success', label: 'admin.plusActive' },
  slowed: { tone: 'warning', label: 'admin.plusSlowed' },
  blocked: { tone: 'danger', label: 'admin.plusBlocked' },
  ended: { tone: 'neutral', label: 'admin.plusEnded' },
} as const satisfies Record<LicenceState, unknown>;

export function PlusLicence(props: Readonly<PlusNotesProps>) {
  const { licence, isUnpaid } = props;
  const t = useT();
  const { tone, label } = STATE[licence.standing.state];
  const { included } = licence.accounts;
  return (
    <Box gap={18}>
      <Row between gap={16}>
        <Box shrink={1} minW={0}>
          <Text variant="cardTitle">
            {included ? t('admin.plusPlanAccounts', { count: included }) : t('admin.plusUnlimited')}
          </Text>
          <Term until={licence.paidUntil} renews={licence.renews && !isUnpaid} />
        </Box>
        <Badge tone={tone}>{t(label)}</Badge>
      </Row>
      <PlusNotes {...props} />
      <Use licence={licence} />
    </Box>
  );
}

interface TermProps {
  until?: number | null;
  renews: boolean;
}

function Term({ until, renews }: Readonly<TermProps>) {
  const t = useT();
  const day = useDay();
  const term = renews ? 'admin.plusRenews' : 'admin.plusPaidUntil';
  return (
    <Text variant="meta" color="textDim" mt={2}>
      {until ? t(term, { date: day(until) }) : t('admin.plusForLife')}
    </Text>
  );
}

function Use({ licence: { traffic, accounts } }: Readonly<{ licence: Licence }>) {
  const t = useT();
  const day = useDay();
  const { bytes } = useFormat();
  return (
    <>
      <PlusMeter
        label={t('admin.plusTraffic')}
        used={traffic.used}
        included={traffic.included}
        write={bytes}
        hint={t('admin.plusResets', { date: day(traffic.resetsAt) })}
      />
      <PlusMeter
        label={t('admin.plusAccounts')}
        used={accounts.count ?? 0}
        included={accounts.included}
        write={String}
      />
    </>
  );
}
