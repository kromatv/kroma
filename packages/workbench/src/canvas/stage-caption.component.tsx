import { styles, Text, useStyles } from '@kromatv/ui/kit';

/** The small print over a stage that is not drawn one to one. */
function StageCaption({ parts }: Readonly<{ parts: readonly (string | null)[] }>) {
  const s = useStyles(sDefinition);
  return (
    <Text variant="meta" color="textDim" style={s.caption}>
      {parts.filter(Boolean).join('  ·  ')}
    </Text>
  );
}

const sDefinition = styles({ caption: { fontSize: 11, opacity: 0.75 } });

export { StageCaption };
