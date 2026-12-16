import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import { space } from '@kromatv/ui/tokens';
import { MEASURE } from './mdx.component';

interface DocHeaderProps {
  overline: string;
  title: string;
  summary?: string | undefined;
  compact: boolean;
}

/** An article's overline, title and summary, ruled off from the body so the three read as one
 *  block rather than as its first paragraphs. */
function DocHeader({ overline, title, summary, compact }: Readonly<DocHeaderProps>) {
  const s = useStyles(sDefinition);

  return (
    <Box
      gap={compact ? space[1] : space[2]}
      pb={compact ? space[4] : space[6]}
      maxW={MEASURE.prose}
      style={s.header}
    >
      <Text variant="overline" color="accent">
        {overline}
      </Text>
      <Text variant={compact ? 'h2' : 'heading'}>{title}</Text>
      {summary ? (
        <Text variant="body" color="textDim">
          {summary}
        </Text>
      ) : null}
    </Box>
  );
}

const sDefinition = styles({
  header: { borderBottomWidth: 1, borderBottomColor: 'border' },
});

export { DocHeader };
