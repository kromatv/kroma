import { EmptyState, type IconName } from '@kromatv/ui/kit';

export function EmptyNote({
  icon,
  title,
  hint,
}: Readonly<{ icon: IconName; title: string; hint?: string }>) {
  return (
    <EmptyState.Root icon={icon}>
      <EmptyState.Title>{title}</EmptyState.Title>
      {hint ? <EmptyState.Hint>{hint}</EmptyState.Hint> : null}
    </EmptyState.Root>
  );
}
