import { AlphabetRail, Box, NavPill } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLab } from '#mobile/lib/lab';
import { Lens } from '../../../../packages/ui/src/components/molecules/nav-pill/nav-pill-lens.component';
import { Bubble } from '../../../../packages/ui/src/components/molecules/alphabet-rail/alphabet-rail-lens';

const TABS = ['home', 'search', 'movie', 'device-tv', 'bookmark', 'user-circle'] as const;
const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

function Bar({ upright = false }: { upright?: boolean }) {
  const [on, setOn] = useState<string>('search');
  const asked = useLab().split(':')[2];
  useEffect(() => {
    if (asked) setOn(asked);
  }, [asked]);
  return (
    <NavPill.Root size="sm" tone="neutral" labels="none" orientation={upright ? 'vertical' : 'horizontal'}>
      <NavPill.Backdrop amount={15} />
      {TABS.map((tab) => (
        <NavPill.Item key={tab} icon={tab} label={tab} active={tab === on} onPress={() => setOn(tab)} />
      ))}
    </NavPill.Root>
  );
}

function Rail({ first, last, size }: { first: string; last: string; size?: 'sm' }) {
  const [range, setRange] = useState({ first, last });
  const asked = useLab().split(':')[3];
  useEffect(() => {
    if (asked) setRange({ first: asked, last: asked });
  }, [asked]);
  return (
    <AlphabetRail.Root size={size} label="A-Z" range={range} onJump={(l) => setRange({ first: l, last: l })}>
      {LETTERS.map((letter) => (
        <AlphabetRail.Item key={letter} value={letter} disabled={'QXZ'.includes(letter)} label={letter} />
      ))}
    </AlphabetRail.Root>
  );
}

export function Kit() {
  return (
    <View style={{ flex: 1 }}>
      <Box absolute style={{ right: 6, top: 120 }}>
        <Rail first="F" last="F" size="sm" />
      </Box>
      <Box absolute style={{ right: 130, top: 120 }}>
        <Rail first="F" last="I" size="sm" />
      </Box>
      <Box absolute style={{ left: 16, top: 160 }}>
        <Bar upright />
      </Box>
      <Box absolute style={{ left: 16, top: 520, width: 190, height: 56 }}>
        <NavPill.Root size="sm" labels="none">
          <NavPill.Backdrop amount={15} />
          <Lens rect={{ x: 62, y: 6, width: 58, height: 44 }} chase tone="neutral" />
          <NavPill.Item icon="home" label="h" onPress={() => {}} />
          <NavPill.Item icon="search" label="s" onPress={() => {}} />
          <NavPill.Item icon="movie" label="m" onPress={() => {}} />
        </NavPill.Root>
      </Box>
      <Box absolute style={{ right: 200, top: 40, width: 40, height: 600 }} pointerEvents="none">
        <Bubble letter="K" y={420} />
      </Box>
      <Box absolute style={{ left: 12, right: 12, bottom: 42 }}>
        <Bar />
      </Box>
    </View>
  );
}
