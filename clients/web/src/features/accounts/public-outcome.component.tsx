import { Box, Text } from '@kromatv/ui/kit';
import { PublicWayOut } from '#web/features/accounts/public-way-out.component';

/** What became of a link a person followed, in place of the form it opens, and
 * where to go from there. */
export function PublicOutcome({ title, desc }: Readonly<{ title: string; desc: string }>) {
  return (
    <Box align="center">
      <Text variant="heading" accessibilityRole="header" textAlign="center" mb={8}>
        {title}
      </Text>
      <Text variant="body" color="textMuted" textAlign="center">
        {desc}
      </Text>
      <Box mt={24}>
        <PublicWayOut />
      </Box>
    </Box>
  );
}
