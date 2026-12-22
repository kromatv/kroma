import { Box } from '@kromatv/ui/kit';
import { Unread } from '#web/shared/ui/page/unread.component';

/** Why a list of titles could not be read. */
export function TitlesUnread({ error }: Readonly<{ error: unknown }>) {
  return (
    <Box mt={32}>
      <Unread error={error} />
    </Box>
  );
}
