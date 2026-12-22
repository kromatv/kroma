import type { TypeRole } from '@kromatv/ui/kit';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { Placeable } from '#site/components/placeable.component';
import { type Part, partsOf } from '#site/lib/placeables';
import { placeableHint } from '#site/lib/plural-examples';

/** How a text with placeables is drawn, and what pressing a placeable does. */
export interface PlaceableLook {
  variant?: TypeRole;
  color?: 'text' | 'textMuted' | 'textDim';
  plural: boolean;
  onInsert?: (value: string) => void;
}

function chipOf(part: Exclude<Part, { kind: 'text' }>, { plural, onInsert }: PlaceableLook) {
  return (
    <Placeable
      key={part.at}
      value={part.value}
      tone={part.kind}
      hint={placeableHint(part, { plural })}
      onInsert={onInsert ? () => onInsert(part.value) : undefined}
    />
  );
}

/** A message's text with its placeholders and references drawn as chips; `onInsert` makes them insert into the field. */
export function PlaceableText({ text, look }: Readonly<{ text: string; look: PlaceableLook }>) {
  return (
    <Text variant={look.variant ?? 'body'} color={look.color ?? 'text'}>
      {partsOf(text).map((part) => (part.kind === 'text' ? part.value : chipOf(part, look)))}
    </Text>
  );
}
