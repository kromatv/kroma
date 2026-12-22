import { Box, Text } from '@kromatv/ui/kit';

/** What became of a link a person followed, in place of the form it opens. */
export function PublicOutcome({ title, desc }: Readonly<{ title: string; desc: string }>) {
  return (
    <Box>
      <Text variant="heading" accessibilityRole="header" textAlign="center" mb={8}>
        {title}
      </Text>
      <Text variant="body" color="textMuted" textAlign="center">
        {desc}
      </Text>
    </Box>
  );
}
