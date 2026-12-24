import { EmptyState, type IconName } from '@kromatv/ui/kit';

/** What a page that holds nothing shows in place of its content. */
export function EmptyPage({
  icon,
  title,
  hint,
}: Readonly<{ icon: IconName; title: string; hint: string }>) {
  return (
    <EmptyState.Root layout="fill" icon={icon}>
      <EmptyState.Title>{title}</EmptyState.Title>
      <EmptyState.Hint>{hint}</EmptyState.Hint>
    </EmptyState.Root>
  );
}
