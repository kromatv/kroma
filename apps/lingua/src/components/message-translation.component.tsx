import { styles } from '@kromatv/ui/kit';
import { Column, Row } from '@kromatv/ui/kit/atoms/box';
import { HighlightedField } from '#site/components/highlighted-field.component';
import { MessageIssues } from '#site/components/message-issues.component';
import { PlaceableText } from '#site/components/placeable-text.component';
import { SaveState } from '#site/components/save-state.component';
import { VariablesLine } from '#site/components/variables-line.component';
import type { useMessageField } from '#site/lib/use-message-field.hook';
import type { RowView } from '#site/lib/views';

type MessageField = ReturnType<typeof useMessageField>;

interface TranslationProps {
  row: RowView;
  field: MessageField;
}

function Written({ row, field }: Readonly<TranslationProps>) {
  const variablesId = `variables:${row.key}`;
  const wiring = { ...field.entry, row, value: field.value, describedBy: variablesId };
  return (
    <>
      <HighlightedField wiring={wiring} />
      <Row gap={10} wrap between align="center">
        <VariablesLine id={variablesId} variables={field.variables} onInsert={field.insert} />
        <SaveState status={field.status} />
      </Row>
    </>
  );
}

function ReadOnly({ row, field }: Readonly<TranslationProps>) {
  const look = {
    plural: row.plural !== null,
    color: field.value ? 'textMuted' : 'textDim',
  } as const;
  return <PlaceableText text={field.value || 'Not translated yet'} look={look} />;
}

const s = styles({
  side: { gap: 6, grow: 1, shrink: 1, basis: 'auto', minW: 0, '@md': { basis: 0 } },
});

/** The viewer's text for one form of a message: the field to write it in when it is `editable`, how its last save went, and what is wrong with it. */
export function MessageTranslation({
  editable,
  ...message
}: Readonly<TranslationProps & { editable: boolean }>) {
  return (
    <Column style={s.side}>
      {editable ? <Written {...message} /> : <ReadOnly {...message} />}
      <MessageIssues issues={message.field.issues} />
    </Column>
  );
}
