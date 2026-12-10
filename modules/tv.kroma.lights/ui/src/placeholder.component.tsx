import { Box, type IconName, IconWell, Row, Surface, Text } from '@kromatv/ui/kit';

/** What a part of the page shows while it waits on something: a glyph, what
 *  is missing and how to get it. */
export function Placeholder({
  icon,
  title,
  hint,
}: Readonly<{ icon: IconName; title: string; hint: string }>) {
  return (
    <Surface elevated pad="none" px={20} py={18}>
      <Row gap={16} align="center">
        <IconWell name={icon} />
        <Box flex={1} gap={2}>
          <Text variant="cardTitle">{title}</Text>
          <Text variant="meta" color="textDim">
            {hint}
          </Text>
        </Box>
      </Row>
    </Surface>
  );
}
