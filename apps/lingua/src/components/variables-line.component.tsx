import { Box, Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { Placeable } from '#site/components/placeable.component';
import type { Variable, VariableState } from '#site/lib/placeables';

const STATE: Record<VariableState, { hint: string; insertable: boolean }> = {
  present: { hint: 'In your translation', insertable: false },
  missing: { hint: 'Missing from your translation. Press to insert it.', insertable: true },
  optional: {
    hint: 'This plural form may leave it out. Press to insert it.',
    insertable: true,
  },
  unknown: { hint: 'Not in the source: the app would show it as written', insertable: false },
};

/** The source's placeholders as the translation being typed uses them, and any it names that the source does not. */
export function VariablesLine({
  id,
  variables,
  onInsert,
}: Readonly<{ id: string; variables: readonly Variable[]; onInsert: (value: string) => void }>) {
  if (variables.length === 0) {
    return null;
  }
  return (
    <Row nativeID={id} gap={6} wrap align="center" accessibilityLiveRegion="polite">
      <Text variant="meta" color="textDim">
        Variables
      </Text>
      {variables.map(({ name, value, state }) => (
        <Box key={name}>
          <Placeable
            value={value}
            tone={state}
            hint={STATE[state].hint}
            onInsert={STATE[state].insertable ? () => onInsert(value) : undefined}
          />
        </Box>
      ))}
    </Row>
  );
}
