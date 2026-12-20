import { useT } from '@kromatv/ui';
import { Box, Button, EmptyState } from '@kromatv/ui/kit';
import { PageFrame } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** What an invitation's link shows once its room cannot be joined. */
export function RoomGone() {
  const t = useT();
  return (
    <PageFrame>
      <Box mt={40}>
        <EmptyState.Root icon="users-group">
          <EmptyState.Title>{t('together.roomGone')}</EmptyState.Title>
          <EmptyState.Actions>
            <Button variant="glass" size="sm" icon="home" label={t('error.home')} asChild>
              <RouteLink to="/" />
            </Button>
          </EmptyState.Actions>
        </EmptyState.Root>
      </Box>
    </PageFrame>
  );
}
