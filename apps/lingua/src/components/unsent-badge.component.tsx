import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { Box } from '@kromatv/ui/kit/atoms/box';

/** How many edits of a section the viewer has not sent. */
export function UnsentBadge({ drafts }: Readonly<{ drafts: number }>) {
  return (
    <Box>
      <Badge tone="info">{`${drafts} not sent`}</Badge>
    </Box>
  );
}
