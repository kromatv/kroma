import { Box, Focusable, Img, styles, useGrowingCount } from '@kromatv/ui/kit';
import { type NativeScrollEvent, ScrollView } from 'react-native';
import { iconifyPicture } from '../../library/iconify';
import { type TablerIcons, tablerPicture } from '../../library/tabler';
import { pictureUrl } from '../lib/picture';

const STEP = 180;
const AHEAD = 600;
const INK = '#F5F5F7';

interface GridProps {
  tabler: TablerIcons;
  names: readonly string[];
  chosen: string | null;
  onPick: (name: string) => void;
}

const nearTheEnd = ({ contentOffset, layoutMeasurement, contentSize }: NativeScrollEvent) =>
  contentOffset.y + layoutMeasurement.height > contentSize.height - AHEAD;

function sourceOf(tabler: TablerIcons, name: string): string {
  const drawn = tablerPicture(tabler, name, INK);
  return drawn ? pictureUrl(drawn) : iconifyPicture(name, INK);
}

/** The icons called `names`, more of them as the grid is scrolled. */
export function IconGrid({ tabler, names, chosen, onPick }: Readonly<GridProps>) {
  const { count, grow } = useGrowingCount(names.length, STEP);
  return (
    <ScrollView
      style={s.scroller}
      scrollEventThrottle={100}
      onScroll={({ nativeEvent }) => (nearTheEnd(nativeEvent) ? grow() : undefined)}
    >
      <Box row wrap gap={4} p={4}>
        {names.slice(0, count).map((name) => (
          <Focusable
            key={name}
            label={name}
            pressed={name === chosen}
            onPress={() => onPick(name)}
            style={[s.tile, name === chosen ? s.chosen : null]}
          >
            <Img src={sourceOf(tabler, name)} alt="" duration={0} style={s.icon} />
          </Focusable>
        ))}
      </Box>
    </ScrollView>
  );
}

const s = styles({
  scroller: { flex: true, minH: 0 },
  tile: {
    w: 46,
    h: 46,
    center: true,
    radius: 'md',
    ':hover': { bg: 'tint/8' },
    ':press': { bg: 'tint/14' },
  },
  chosen: { bg: 'tint/14' },
  icon: { w: 24, h: 24 },
});
