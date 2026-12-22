import type { IconName } from '@kromatv/ui/kit/atoms/icon';
import { EmptyState } from '@kromatv/ui/kit/molecules/empty-state';
import type { ReactNode } from 'react';

/** What a page says where it has nothing to show, with the ways on from there as `children`. */
export function EmptyNotice({
  icon,
  title,
  hint,
  children,
}: Readonly<{ icon: IconName; title: string; hint: string; children: ReactNode }>) {
  return (
    <EmptyState.Root icon={icon}>
      <EmptyState.Title>{title}</EmptyState.Title>
      <EmptyState.Hint>{hint}</EmptyState.Hint>
      <EmptyState.Actions>{children}</EmptyState.Actions>
    </EmptyState.Root>
  );
}
