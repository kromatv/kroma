import type { PageBarItem } from '@kromatv/ui/kit';
import { Stack } from 'expo-router';
import { barOptions } from '#mobile/lib/bar-options';

export interface PageHeaderProps {
  title?: string;
  action?: PageBarItem | null;
}

/** What a page says to the bar it stands under: its name, and `action`, the
 *  page's own, where it has one. The bar brings the way back. */
export function PageHeader({ title = '', action }: Readonly<PageHeaderProps>) {
  return <Stack.Screen options={barOptions({ title, items: action ? [action] : [] })} />;
}
