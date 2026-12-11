import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { EmptyState, type IconName } from '@kromatv/ui/kit';

/** A list's empty state: an icon, a title and, when there is one, a hint. */
export function EmptyNote({
  icon,
  title,
  hint,
}: Readonly<{ icon: IconName; title: MessageKey; hint?: MessageKey }>) {
  const t = useT();
  return (
    <EmptyState.Root icon={icon}>
      <EmptyState.Title>{t(title)}</EmptyState.Title>
      {hint ? <EmptyState.Hint>{t(hint)}</EmptyState.Hint> : null}
    </EmptyState.Root>
  );
}
