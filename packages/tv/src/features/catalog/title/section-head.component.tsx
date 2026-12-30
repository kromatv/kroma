import { Box, gutter, styles, Text } from '@kromatv/ui/kit';

const s = styles({ head: { row: true, align: 'baseline', gap: 16, px: gutter.tv, mb: 20 } });

/** The heading of a section on a title's page, and what it counts beside it. */
export function SectionHead({ title, count }: Readonly<{ title: string; count?: string }>) {
  return (
    <Box style={s.head}>
      <Text variant="headingTv" accessibilityRole="header">
        {title}
      </Text>
      {count ? (
        <Text variant="metaTv" color="textMuted">
          {count}
        </Text>
      ) : null}
    </Box>
  );
}
