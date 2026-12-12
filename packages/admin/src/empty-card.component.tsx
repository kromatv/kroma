import { EmptyState, type IconName, Surface } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface EmptyCardProps {
  icon: IconName;
  title: string;
  children?: ReactNode;
}

/** A card saying a list holds nothing, with the actions in `children` that
 *  would fill it. */
export function EmptyCard({ icon, title, children }: Readonly<EmptyCardProps>) {
  return (
    <Surface radius="xl" pad="lg" border="border">
      <EmptyState.Root icon={icon}>
        <EmptyState.Title>{title}</EmptyState.Title>
        {children ? <EmptyState.Actions>{children}</EmptyState.Actions> : null}
      </EmptyState.Root>
    </Surface>
  );
}
