import { Box, ListRow, Progress, Section, styles, Text } from '@kromatv/ui/kit';
import { useKeepAwake } from 'expo-keep-awake';
import { useDownloads } from '#mobile/lib/downloads';
import type { Arrival } from '#mobile/lib/downloads/pace/forecast';
import { useT } from '#mobile/lib/i18n';
import { type } from '#mobile/lib/theme';
import { DOT } from './dot';
import { MEDIA_INSET } from './row-room';
import { TransferRow } from './transfer-row.component';
import { remaining, type Telling, type Transfer } from './transfers';
import { useUnderWay } from './under-way.hook';
import { WaitingRow } from './waiting-row.component';

interface WholeProps {
  transfers: readonly Transfer[];
  whole: Arrival;
  telling: Telling;
}

function headlineOf({ transfers, whole, telling }: WholeProps): string {
  return transfers[0]?.mode === 'paused'
    ? telling.t('offline.paused')
    : remaining(telling, whole.seconds);
}

/** When everything asked for is on the phone, and how much of it already is. */
function Whole(props: Readonly<WholeProps>) {
  const { transfers, whole, telling } = props;
  const { t, bytes } = telling;
  const { done, total } = whole;
  const count = t('content.titleCount', { count: transfers.length });
  const size = total && bytes(total);
  const far = size && done > 0 ? t('offline.ofSize', { done: bytes(done), total: size }) : size;

  return (
    <Box style={s.whole}>
      <Text style={s.headline}>{headlineOf(props)}</Text>
      <Progress value={total ? done / total : 0} label={t('offline.inProgress')} />
      <Text style={s.facts}>{[count, far].filter(Boolean).join(DOT)}</Text>
    </Box>
  );
}

function ScreenAwake() {
  useKeepAwake('downloads');
  return null;
}

/** What the phone is downloading: the time left for all of it once there are
 *  several titles, then a row for each. The screen stays on while one of them
 *  moves, since a locked phone slows it down. Draws nothing while there is none. */
export function UnderWay() {
  const t = useT();
  const { downloading, waiting } = useDownloads();
  const { transfers, titles, whole, telling } = useUnderWay();
  const several = transfers.length > 1;
  const rows = transfers.map((transfer) => {
    const { id } = transfer.item;
    const arrival = titles.get(id) ?? whole;
    return <TransferRow key={id} transfer={transfer} arrival={arrival} telling={telling} />;
  });
  if (rows.length + waiting.length === 0) {
    return null;
  }
  return (
    <Section.Root>
      {downloading.length > 0 ? <ScreenAwake /> : null}
      <Section.Header>
        <Section.Title>{t('offline.inProgress')}</Section.Title>
      </Section.Header>
      <ListRow.Group divider={MEDIA_INSET}>
        {several ? <Whole transfers={transfers} whole={whole} telling={telling} /> : null}
        {rows}
        {waiting.map(({ item }) => (
          <WaitingRow key={item.id} item={item} />
        ))}
      </ListRow.Group>
    </Section.Root>
  );
}

const s = styles({
  whole: { gap: 10, px: MEDIA_INSET, pt: 12, pb: 14 },
  headline: { ...type.heading },
  facts: { ...type.caption },
});
