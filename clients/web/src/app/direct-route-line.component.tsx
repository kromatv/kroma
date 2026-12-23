import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { useDirectRoute } from '#web/shared/lib/connection/direct-connection';
import { routeHost } from '#web/shared/lib/connection/direct-offer';

/** The direct route to the server, while one is in use. */
export function DirectRouteLine() {
  const t = useT();
  const { route } = useDirectRoute();
  if (!route) {
    return null;
  }
  return (
    <Box px={6}>
      <Text variant="meta" color="textDim" lines={1}>
        {t('connection.directRoute', { host: routeHost(route) })}
      </Text>
    </Box>
  );
}
