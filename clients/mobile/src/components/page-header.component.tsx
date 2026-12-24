import type { PageBarItem } from '@kromatv/ui/kit';
import { Stack } from 'expo-router';
import { barItemOptions } from '#mobile/lib/bar-item-options';

export interface PageHeaderProps {
  title?: string;
  action?: PageBarItem | null;
}

/** What a page says to the bar it stands under: its name, and `action`, the
 *  page's own, where it has one. The bar brings the way back. */
export function PageHeader({ title = '', action }: Readonly<PageHeaderProps>) {
  return <Stack.Screen options={{ title, ...barItemOptions(action ? [action] : []) }} />;
}
