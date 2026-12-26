import { EmptyState, type IconName } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface EmptyPageProps {
  icon?: IconName;
  /** A picture that stands above the words. The icon is left out for it. */
  art?: ReactNode;
  title: string;
  hint: string;
}

/** What a page that holds nothing shows in place of its content. */
export function EmptyPage({ icon, art, title, hint }: Readonly<EmptyPageProps>) {
  return (
    <EmptyState.Root layout="fill" icon={art ? undefined : icon}>
      {art ? <EmptyState.Media variant="plain">{art}</EmptyState.Media> : null}
      <EmptyState.Title>{title}</EmptyState.Title>
      <EmptyState.Hint>{hint}</EmptyState.Hint>
    </EmptyState.Root>
  );
}
