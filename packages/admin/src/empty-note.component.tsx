import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { EmptyState, type IconName } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';

type Shape = Pick<ComponentProps<typeof EmptyState.Root>, 'size' | 'layout'>;

/** A list's empty state: an icon, a title and, when there is one, a hint,
 *  at the `size` and `layout` the kit's empty state takes. */
export function EmptyNote({
  icon,
  title,
  hint,
  ...shape
}: Readonly<{ icon: IconName; title: MessageKey; hint?: MessageKey } & Shape>) {
  const t = useT();
  return (
    <EmptyState.Root icon={icon} {...shape}>
      <EmptyState.Title>{t(title)}</EmptyState.Title>
      {hint ? <EmptyState.Hint>{t(hint)}</EmptyState.Hint> : null}
    </EmptyState.Root>
  );
}
