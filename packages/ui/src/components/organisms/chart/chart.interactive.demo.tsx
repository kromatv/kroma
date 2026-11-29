import { useState } from 'react';
import { Text } from '#ui/components/atoms/text';
import { Card } from '#ui/components/molecules/card';
import { SegmentGroup } from '#ui/components/molecules/segment-group';
import { Chart } from './chart.component';

const DESKTOP = [
  222, 97, 167, 242, 373, 301, 245, 409, 59, 261, 327, 292, 342, 137, 120, 138, 446, 364, 243, 89,
  137, 224, 138, 387, 215, 75, 383, 122, 315, 454,
];

const MOBILE = [
  150, 180, 120, 260, 290, 340, 180, 320, 110, 190, 350, 210, 380, 220, 170, 190, 360, 410, 180,
  150, 200, 170, 230, 290, 250, 130, 420, 180, 240, 380,
];

const VISITORS = DESKTOP.map((desktop, day) => ({
  date: `Apr ${day + 1}`,
  desktop,
  mobile: MOBILE[day] ?? 0,
}));

type Device = 'desktop' | 'mobile';

const total = (days: readonly number[]) => days.reduce((sum, day) => sum + day, 0);

const DEVICES: Readonly<Record<Device, { label: string; total: string }>> = {
  desktop: { label: 'Desktop', total: total(DESKTOP).toLocaleString('en-US') },
  mobile: { label: 'Mobile', total: total(MOBILE).toLocaleString('en-US') },
};

const ORDER: readonly Device[] = ['desktop', 'mobile'];

function DevicePicker({
  device,
  onDeviceChange,
}: Readonly<{ device: Device; onDeviceChange: (next: Device) => void }>) {
  return (
    <SegmentGroup.Root label="Device" value={device} onValueChange={onDeviceChange}>
      {ORDER.map((each) => (
        <SegmentGroup.Item key={each} value={each} label={DEVICES[each].label}>
          <Text variant="meta" color="textMuted">
            {DEVICES[each].label}
          </Text>
          <Text variant="title">{DEVICES[each].total}</Text>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

/**
 * shadcn's interactive bar chart. The two segments in the header carry each
 * device's total and pick the series the plot draws; under a D-pad they are
 * one stop each and the plot is none, since it is a figure rather than a
 * control.
 *
 * @name Bar chart, interactive
 */
export default function InteractiveBarChart() {
  const [device, setDevice] = useState<Device>('desktop');
  const { label, total: sum } = DEVICES[device];
  return (
    <Card.Root>
      <Card.Header>
        <Card.Title>Bar Chart - Interactive</Card.Title>
        <Card.Subtitle>Showing total visitors for the last 3 months</Card.Subtitle>
        <Card.Actions>
          <DevicePicker device={device} onDeviceChange={setDevice} />
        </Card.Actions>
      </Card.Header>
      <Card.Body>
        <Chart.Root
          data={VISITORS}
          x="date"
          height={250}
          label={`${label} visitors, ${sum} in all`}
        >
          <Chart.Grid />
          <Chart.Bar series={device} label={label} />
          <Chart.Axis edge="bottom" />
          <Chart.Tooltip />
        </Chart.Root>
      </Card.Body>
    </Card.Root>
  );
}
