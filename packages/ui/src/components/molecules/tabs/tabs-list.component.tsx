import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { useDirection } from '#ui/lib/language/direction';
import { CONTROL } from '#ui/lib/field/field-shell';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { MEMBER_INSET } from '#ui/lib/focus-ring/ring-scope';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import {
  ListContext,
  type TabsState,
  type TabsVariant,
  tabForKey,
  useTabsPart,
} from './tabs-context';

interface TabsListProps {
  /** `default` sets the tabs in a filled well; `line` underlines the selected one. */
  variant?: TabsVariant;
  /** Only a DIRECT <Tabs.Item> joins the arrow-key order and names its panel. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

const WELL = {
  default: { bg: 'surface2', border: 'borderStrong' },
  line: {},
} as const;

interface KeyPress {
  nativeEvent: { key: string };
  preventDefault: () => void;
}

function useTabKeys(tabs: TabsState) {
  const direction = useDirection();
  return (event: KeyPress) => {
    const next = tabForKey(event.nativeEvent.key, tabs, direction);
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    tabs.select(next);
    tabs.focusTab(next);
  };
}

/** The tablist: the tabs in order, one focus stop for Tab, and the arrows. */
function List({ variant = 'default', children, style }: Readonly<TabsListProps>) {
  const tabs = useTabsPart('List');
  const onKeyDown = useTabKeys(tabs);
  const Group = tabs.orientation === 'vertical' ? FocusColumn : FocusRegion;
  return (
    <ListContext value={variant}>
      <RingScope placement="inside">
        <Group>
          <Box
            row={tabs.orientation === 'horizontal'}
            self="flex-start"
            gap={MEMBER_INSET}
            p={MEMBER_INSET}
            radius={CONTROL[tabs.size].radius}
            {...WELL[variant]}
            role="tablist"
            accessibilityLabel={tabs.label}
            onKeyDown={onKeyDown}
            style={style}
          >
            {children}
          </Box>
        </Group>
      </RingScope>
    </ListContext>
  );
}

export type { TabsListProps };
export { List };
