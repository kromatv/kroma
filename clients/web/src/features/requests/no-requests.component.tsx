import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Button, EmptyState, type IconName } from '@kromatv/ui/kit';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

interface NoRequestsProps {
  icon: IconName;
  title: MessageKey;
  button?: { variant: 'glass'; icon: IconName };
}

/** What a list of the requests page shows when it holds none, with the way to a title to ask for. */
export function NoRequests({ icon, title, button }: Readonly<NoRequestsProps>) {
  const t = useT();
  return (
    <EmptyState.Root icon={icon}>
      <EmptyState.Title>{t(title)}</EmptyState.Title>
      <EmptyState.Actions>
        <Button size="sm" label={t('requests.myEmptyCta')} {...button} asChild>
          <RouteLink to="/search" search={{ q: '', type: 'all' }} />
        </Button>
      </EmptyState.Actions>
    </EmptyState.Root>
  );
}
