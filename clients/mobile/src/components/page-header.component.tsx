import { Stack } from 'expo-router';
import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title?: string;
  right?: ReactNode;
}

/** What a page says to the bar it stands under: its name, and `right`, the
 *  page's own action, where it has one. The bar brings the way back. */
export function PageHeader({ title = '', right }: Readonly<PageHeaderProps>) {
  return <Stack.Screen options={{ title, headerRight: right ? () => right : undefined }} />;
}
