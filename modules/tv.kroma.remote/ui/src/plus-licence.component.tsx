import { useT } from '@kromatv/module-sdk';
import { Badge, Box, Row, Text } from '@kromatv/ui/kit';
import type { LicenceState } from './api.gen';
import { PlusMeter } from './plus-meter.component';
import { PlusNotes, type PlusNotesProps } from './plus-notes.component';
import { PlusWay } from './plus-way.component';
import { useDay } from './use-day.hook';
import { useSize } from './use-size.hook';

const STATE = {
  active: { tone: 'success', label: 'admin.plusActive' },
  slowed: { tone: 'warning', label: 'admin.plusSlowed' },
  blocked: { tone: 'danger', label: 'admin.plusBlocked' },
  ended: { tone: 'neutral', label: 'admin.plusEnded' },
} as const satisfies Record<LicenceState, unknown>;

export function PlusLicence(props: Readonly<PlusNotesProps>) {
  const { licence, isUnpaid } = props;
  const t = useT();
  const { state } = licence.standing;
  const { tone, label } = STATE[state];
  const size = useSize();
  const { included } = licence.traffic;
  const isCarried = state === 'active' || state === 'slowed';
  return (
    <Box gap={18}>
      <Row between gap={16}>
        <Box shrink={1} minW={0}>
          <Text variant="cardTitle">
            {included
              ? t('admin.plusPlanSize', { size: size(included) })
              : t('admin.plusUnlimited')}
          </Text>
          <Term until={licence.paidUntil} renews={licence.renews && !isUnpaid} />
        </Box>
        <Badge tone={tone}>{t(label)}</Badge>
      </Row>
      <PlusNotes {...props} />
      <PlusMeter traffic={licence.traffic} />
      {isCarried ? <PlusWay /> : null}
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
