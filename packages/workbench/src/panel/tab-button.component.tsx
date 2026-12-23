import { Box, Focusable, Icon, styles, sv, Text, useStyles } from '@kromatv/ui/kit';
import { TAB } from '../chrome';
import type { Tab } from './tabs';

interface TabButtonProps {
  tab: Tab;
  active: boolean;
  onPress: () => void;
}

function TabButton({ tab, active, onPress }: Readonly<TabButtonProps>) {
  const s = useStyles(sDefinition);
  const ink = active ? 'accent' : 'textDim';

  return (
    <Focusable label={tab.name} ring={false} onPress={onPress} sv={tabButton} vars={{ active }}>
      {({ slots }) => (
        <>
          <Icon name={tab.glyph} size={14} color={ink} />
          <Text variant="meta" lines={1} style={slots.label}>
            {tab.name}
          </Text>
          <Box px={5} shrink={0} radius="pill" bg={active ? 'accentSoft' : 'surface2'}>
            <Text variant="meta" color={ink} style={s.badge}>
              {tab.count}
            </Text>
          </Box>
        </>
      )}
    </Focusable>
  );
}

const sDefinition = styles({ badge: { fontSize: 10.5, font: 'mono', lineHeight: 16 } });

// `minW: 0` is what lets the label truncate; without it a flex item refuses to
// shrink below its content and the row spills.
const tabButton = sv({
  slots: {
    root: {
      ...TAB,
      row: true,
      align: 'center',
      gap: 7,
      shrink: 1,
      minW: 0,
      _focus: { bg: 'white/6' },
    },
    label: { fontSize: 12.5, fontWeight: '600', shrink: 1, color: 'textDim' },
  },
  variants: {
    active: {
      true: { root: { borderBottomColor: 'accent' }, label: { color: 'text' } },
    },
  },
  defaults: { active: false },
});

export { TabButton };
