import { Box, SegmentGroup, Spinner } from '@kromatv/ui/kit';
import { Suspense, useState } from 'react';
import type { TablerIcons } from '../../library/tabler';
import { useIcon } from '../state/studio-context';
import { DrawingPanel } from './drawing-panel.component';
import { IconPicker } from './icon-picker.component';
import { LettersPanel } from './letters-panel.component';

const WAYS = { icons: 'Icons', letters: 'Letters', drawing: 'Your SVG' } as const;

type Way = keyof typeof WAYS;

const isWay = (key: string): key is Way => key in WAYS;

function Panel({ way, icons }: Readonly<{ way: Way; icons: Promise<TablerIcons> }>) {
  if (way === 'icons') {
    return (
      <Suspense fallback={<Spinner label="Opening the icons" />}>
        <IconPicker icons={icons} />
      </Suspense>
    );
  }
  return way === 'letters' ? <LettersPanel /> : <DrawingPanel />;
}

/** What stands on the icon: one from a library, letters or a drawing. */
export function GlyphPanel({ icons }: Readonly<{ icons: Promise<TablerIcons> }>) {
  const { design } = useIcon();
  const [way, setWay] = useState<Way>(design.glyph.kind === 'letters' ? 'letters' : 'icons');
  return (
    <Box flex minH={0} gap={16}>
      <SegmentGroup.Root label="What to draw" stretch value={way} onValueChange={setWay}>
        {Object.keys(WAYS)
          .filter(isWay)
          .map((key) => (
            <SegmentGroup.Item key={key} value={key}>
              <SegmentGroup.Label>{WAYS[key]}</SegmentGroup.Label>
            </SegmentGroup.Item>
          ))}
      </SegmentGroup.Root>
      <Panel way={way} icons={icons} />
    </Box>
  );
}
