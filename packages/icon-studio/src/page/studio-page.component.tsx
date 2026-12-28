import { Box, EmptyState, ScrollArea, styles, useResponsive } from '@kromatv/ui/kit';
import { use, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import type { TablerIcons } from '../library/tabler';
import type { Desk } from '../wire';
import { GlyphPanel } from './glyphs/glyph-panel.component';
import { FinishPanel } from './panels/finish-panel.component';
import { GroundPanel } from './panels/ground-panel.component';
import { LookPanel } from './panels/look-panel.component';
import { InKroma } from './stage/in-kroma.component';
import { Stage } from './stage/stage.component';
import { usePageKeys } from './state/page-keys.hook';
import { useStudio } from './state/studio.hook';
import { StudioContext } from './state/studio-context';
import { TopBar } from './top-bar.component';

const LARGEST = 420;

function Middle() {
  const [room, setRoom] = useState(0);
  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    setRoom(Math.floor(layout.width));
  return (
    <Box style={s.middle} onLayout={onLayout}>
      <Box align="center" py={28}>
        {room > 0 ? <Stage side={Math.min(LARGEST, room - 40)} /> : null}
      </Box>
      <InKroma />
    </Box>
  );
}

function Controls() {
  return (
    <Box gap={32} p={20}>
      <LookPanel />
      <GroundPanel />
      <FinishPanel />
    </Box>
  );
}

interface PartsProps {
  icons: Promise<TablerIcons>;
}

function SideBySide({ icons }: Readonly<PartsProps>) {
  return (
    <Box row flex minH={0}>
      <Box style={[s.side, s.library]}>
        <GlyphPanel icons={icons} />
      </Box>
      <ScrollArea flex minW={0}>
        <Middle />
      </ScrollArea>
      <ScrollArea style={s.side}>
        <Controls />
      </ScrollArea>
    </Box>
  );
}

function Stacked({ icons }: Readonly<PartsProps>) {
  return (
    <ScrollArea flex minH={0}>
      <Middle />
      <Box h={420} p={20}>
        <GlyphPanel icons={icons} />
      </Box>
      <Controls />
    </ScrollArea>
  );
}

function Studio({ desk, icons }: Readonly<PartsProps & { desk: Desk }>) {
  const studio = useStudio(desk);
  usePageKeys(studio);
  const wide = useResponsive({ base: false, lg: true });
  return (
    <StudioContext value={studio}>
      <Box flex minH={0} bg="bg">
        <TopBar icons={icons} />
        {wide ? <SideBySide icons={icons} /> : <Stacked icons={icons} />}
      </Box>
    </StudioContext>
  );
}

interface StudioPageProps extends PartsProps {
  desk: Promise<Desk | null>;
}

/** The icon studio, on the module `desk` holds. */
export function StudioPage({ desk, icons }: Readonly<StudioPageProps>) {
  const opened = use(desk);
  return opened ? (
    <Studio desk={opened} icons={icons} />
  ) : (
    <EmptyState.Root layout="fill" icon="plug-connected-x">
      <EmptyState.Title>The studio has stopped</EmptyState.Title>
      <EmptyState.Hint>Run kroma icon in the module's folder, then open its link.</EmptyState.Hint>
    </EmptyState.Root>
  );
}

const s = styles({
  middle: { w: '100%', maxW: 760, mx: 'auto', px: 20, pb: 40, gap: 12 },
  side: { w: 340, shrink: 0, minH: 0, borderStartWidth: 1, borderStartColor: 'border' },
  library: { p: 16, borderStartWidth: 0, borderEndWidth: 1, borderEndColor: 'border' },
});
