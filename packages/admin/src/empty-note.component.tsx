import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { EmptyState, type IconName } from '@kromatv/ui/kit';
import type { ComponentProps, ReactNode } from 'react';

type Shape = Pick<ComponentProps<typeof EmptyState.Root>, 'size' | 'layout'>;

interface EmptyNoteProps extends Shape {
  icon: IconName;
  title: MessageKey;
  hint?: MessageKey;
  children?: ReactNode;
}

/** The console's empty state: an icon, a short title, a hint when there is
 *  one, and the actions in `children` that would fill what is empty. Small
 *  unless `size` says otherwise, at the `layout` the kit's empty state takes. */
export function EmptyNote({
  icon,
  title,
  hint,
  children,
  size = 'sm',
  layout,
}: Readonly<EmptyNoteProps>) {
  const t = useT();
  return (
    <EmptyState.Root icon={icon} size={size} layout={layout}>
      <EmptyState.Title>{t(title)}</EmptyState.Title>
      {hint ? <EmptyState.Hint>{t(hint)}</EmptyState.Hint> : null}
      {children ? <EmptyState.Actions>{children}</EmptyState.Actions> : null}
    </EmptyState.Root>
  );
}
