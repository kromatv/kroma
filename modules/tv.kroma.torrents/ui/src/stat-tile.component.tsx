import {
  Box,
  Chart,
  type ChartCurve,
  Icon,
  type IconName,
  Row,
  Surface,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { type SpeedField, TRACE_HEIGHT, traceRange } from './queue-figures';
import type { SpeedSample } from './schemas';

type StatTone = 'accent' | 'success' | 'text';

interface StatHeadingProps {
  icon: IconName;
  label: string;
  value: string;
  foot: string;
  tone: StatTone;
}

interface StatTileProps extends StatHeadingProps {
  samples: readonly SpeedSample[];
  field: SpeedField;
  quietCeiling: number;
  curve: ChartCurve;
}

const paintOf = (tone: StatTone) => (tone === 'text' ? 'glyphDim' : tone);

/** One headline number of the queue, over the trace of its last minutes. */
export function StatTile({
  samples,
  field,
  quietCeiling,
  curve,
  ...heading
}: Readonly<StatTileProps>) {
  return (
    <Surface elevated radius="xl" border="border" flex pad="none" px={12} py={10} gap={8}>
      <StatHeading {...heading} />
      <Chart.Root
        data={samples}
        height={TRACE_HEIGHT}
        {...traceRange(samples, field, quietCeiling)}
      >
        <Chart.Area series={field} color={paintOf(heading.tone)} curve={curve} thickness={2} />
      </Chart.Root>
    </Surface>
  );
}

function StatHeading({ icon, label, value, foot, tone }: Readonly<StatHeadingProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box gap={2}>
      <Row gap={6}>
        <Icon name={icon} size={12} thickness={2} color={paintOf(tone)} />
        <Text variant="overline" color="textDim" lines={1}>
          {label}
        </Text>
      </Row>
      <Text variant="cardTitle" color={tone} style={s.value} lines={1}>
        {value}
      </Text>
      <Text variant="meta" color="text/35" lines={1}>
        {foot}
      </Text>
    </Box>
  );
}

const sDefinition = styles({ value: { fontVariant: ['tabular-nums'] } });
