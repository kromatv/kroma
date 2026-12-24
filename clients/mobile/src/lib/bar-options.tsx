import type { PageBarItem } from '@kromatv/ui/kit';
import type { NativeStackNavigationOptions } from 'expo-router';
import { BarTitle } from '#mobile/components/bar-title.component';
import type { BarFade } from '#mobile/lib/bar-fade';
import { barItemOptions } from '#mobile/lib/bar-item-options';

interface BarOptions {
  title: string;
  /** Where the page shows its own title, and the bar takes it over. */
  fade?: BarFade;
  items?: readonly PageBarItem[];
}

/** What a page gives the bar over it: its name, which also names it to whoever
 *  goes back to it, and its controls. */
export function barOptions({ title, fade, items = [] }: BarOptions): NativeStackNavigationOptions {
  return {
    title,
    headerTitle: () => (
      <BarTitle fade={fade} buttons={items.length}>
        {title}
      </BarTitle>
    ),
    ...barItemOptions(items),
  };
}
