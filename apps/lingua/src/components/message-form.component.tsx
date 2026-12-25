import { styles } from '@kromatv/ui/kit';
import { Box, Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { MessageSource } from '#site/components/message-source.component';
import { MessageTranslation } from '#site/components/message-translation.component';
import { pluralExamples } from '#site/lib/plural-examples';
import { type FormProps, useMessageField } from '#site/lib/use-message-field.hook';

function FormName({ plural, locale }: Readonly<{ plural: string; locale: string }>) {
  const examples = pluralExamples(locale, plural);
  return (
    <Row gap={6} align="center">
      <Text variant="overline" color="accentText">
        {plural}
      </Text>
      {examples ? (
        <Text variant="meta" color="textDim">
          {`e.g. ${examples}`}
        </Text>
      ) : null}
    </Row>
  );
}

const s = styles({
  sides: { gap: 10, align: 'stretch', '@md': { row: true, gap: 20, align: 'flex-start' } },
});

/**
 * One form of a message: its source and the stable translations under it,
 * then the viewer's text, beside them on a wide screen. Placeholders show as
 * chips that insert themselves; Alt+V (⌥V on a Mac) inserts the next one missing.
 */
export function MessageForm({ form }: Readonly<{ form: FormProps }>) {
  const { row, editable } = form;
  const field = useMessageField(form);
  return (
    <Box nativeID={row.key} dataSet={{ message: row.key }} gap={8}>
      {row.plural === null ? null : <FormName plural={row.plural} locale={form.target.locale} />}
      <Box style={s.sides}>
        <MessageSource row={row} onInsert={editable ? field.insert : undefined} />
        <MessageTranslation row={row} field={field} editable={editable} />
      </Box>
    </Box>
  );
}
