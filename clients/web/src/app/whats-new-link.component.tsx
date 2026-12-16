import { useT } from '@kromatv/ui';
import { Badge, Sidebar } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { NavItem } from '#web/shared/ui/navigation/nav-item.component';

export function WhatsNewLink() {
  const webRuntime = useWebRuntime();

  const t = useT();
  const { data } = useQuery({
    ...webRuntime.queries.userQueries.releases(),
    refetchOnWindowFocus: true,
  });
  if (!data?.unseen) {
    return null;
  }
  return (
    <NavItem to="/whats-new" icon="sparkles">
      <Sidebar.Label>{t('releases.title')}</Sidebar.Label>
      <Sidebar.Trailing>
        <Badge tone="warning">{data.current}</Badge>
      </Sidebar.Trailing>
    </NavItem>
  );
}
