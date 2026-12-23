import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { WorkbenchLayout } from '../layout';

interface StoryHeadingProps {
  name: string;
  group: string;
  layout: WorkbenchLayout;
}

/** The section and the name over the stage. Takes the two words rather than a
 * `Story`, because the index knows both before the module that draws it has
 * been fetched. */
function StoryHeading({ name, group, layout }: Readonly<StoryHeadingProps>) {
  const s = useStyles(sDefinition);
  const compact = layout.mode === 'compact';

  return (
    <Box px={layout.gutter} pt={compact ? 16 : 22} gap={4}>
      <Text variant="overline" color="accent">
        {group}
      </Text>
      <Text variant="title" style={compact ? s.titleCompact : s.title} lines={1}>
        {name}
      </Text>
    </Box>
  );
}

const sDefinition = styles({ title: { fontSize: 24 }, titleCompact: { fontSize: 20 } });

export { StoryHeading };
