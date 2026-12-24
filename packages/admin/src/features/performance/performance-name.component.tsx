import type { PerfFlag } from '@kromatv/client/performance';
import { Box, Text } from '@kromatv/ui/kit';
import { PerfFlags } from '#admin/features/performance/performance-flags.component';

interface PerfNameProps {
  name: string;
  origin?: string;
  flags: readonly PerfFlag[];
}

/** The cell a measured row opens with: its name, where it comes from, and the
 *  problems its numbers show. */
export function PerfName({ name, origin, flags }: Readonly<PerfNameProps>) {
  return (
    <Box minW={0} gap={4}>
      <Text variant="meta" font="mono" lines={2}>
        {name}
      </Text>
      {origin ? (
        <Text variant="meta" color="textDim" lines={1}>
          {origin}
        </Text>
      ) : null}
      {flags.length > 0 ? <PerfFlags flags={flags} /> : null}
    </Box>
  );
}
