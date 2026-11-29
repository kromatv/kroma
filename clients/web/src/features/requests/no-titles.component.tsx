import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { EmptyState } from '@kromatv/ui/kit';

/** What a list of titles shows in place of its grid when it holds none. */
export function NoTitles({ title, hint }: Readonly<{ title: MessageKey; hint?: MessageKey }>) {
  const t = useT();
  return (
    <EmptyState.Root icon="mood-empty">
      <EmptyState.Title>{t(title)}</EmptyState.Title>
      {hint ? <EmptyState.Hint>{t(hint)}</EmptyState.Hint> : null}
    </EmptyState.Root>
  );
}
