import { type PageBarEntry, type PageBarItem, Row } from '@kromatv/ui/kit';
import type { NativeStackNavigationOptions } from 'expo-router';
import { BarItem } from '#mobile/components/bar-item.component';
import { systemSymbol } from '#mobile/lib/system-symbols';

type SystemItems = NonNullable<NativeStackNavigationOptions['unstable_headerRightItems']>;
type SystemItem = ReturnType<SystemItems>[number];

const NOTHING = () => {};

function drawing(icon: PageBarEntry['icon']) {
  const name = systemSymbol(icon);
  return name && ({ type: 'sfSymbol', name } as const);
}

function menuLine({ label, icon, disabled, onPress = NOTHING }: PageBarEntry) {
  return { type: 'action', label, icon: drawing(icon), disabled, onPress } as const;
}

function systemItem(item: PageBarItem): SystemItem {
  const icon = drawing(item.icon);
  if (!icon || item.loading) {
    return { type: 'custom', element: <BarItem item={item} />, hidesSharedBackground: true };
  }
  const { label, disabled, menu, onPress = NOTHING } = item;
  const face = { label: '', accessibilityLabel: label, icon, disabled };
  return menu
    ? { type: 'menu', ...face, menu: { items: menu.map(menuLine) } }
    : { type: 'button', ...face, onPress };
}

/** A page's controls at the end of the bar over it: buttons and menus of the
 *  system's own on iOS, and the kit's elsewhere. */
export function barItemOptions(items: readonly PageBarItem[]): NativeStackNavigationOptions {
  if (items.length === 0) {
    return { headerRight: undefined, unstable_headerRightItems: undefined };
  }
  return {
    headerRight: () => (
      <Row gap={8} align="center">
        {items.map((item) => (
          <BarItem key={item.label} item={item} />
        ))}
      </Row>
    ),
    unstable_headerRightItems: () => items.map(systemItem),
  };
}
