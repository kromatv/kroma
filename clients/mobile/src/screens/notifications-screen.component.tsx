import { useState } from 'react';
import { useInbox } from '#mobile/components/notifications/inbox.hook';
import { InboxFilters } from '#mobile/components/notifications/inbox-filters.component';
import { InboxList } from '#mobile/components/notifications/inbox-list.component';
import { MarkAllRead } from '#mobile/components/notifications/mark-all-read.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { ErrorBanner, Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

export default function NotificationsScreen() {
  const t = useT();
  const inbox = useInbox();
  const [error, setError] = useState<string | null>(null);

  return (
    <Screen padded={false}>
      <PageHeader
        title={t('notifications.title')}
        right={inbox.unread > 0 ? <MarkAllRead onError={setError} /> : null}
      />
      <InboxFilters inbox={inbox} />
      <ErrorBanner message={error} />
      <InboxList inbox={inbox} onError={setError} />
    </Screen>
  );
}
