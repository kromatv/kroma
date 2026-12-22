import { useT } from '@kromatv/module-sdk';
import { Box, Button, Surface, Text } from '@kromatv/ui/kit';
import { ConditionRow } from './condition-row.component';
import { useFormatSummary } from './format-summary.hook';
import { Notice } from './notice.component';
import { RuleDialog, RuleName } from './rule-dialog.component';
import type { CustomFormat } from './rules-schemas';
import { ADD_BUTTON, type ConditionRows } from './use-condition-rows.hook';
import { useFormatForm } from './use-format-form.hook';

interface FormatEditorProps {
  format: CustomFormat;
  taken: readonly string[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function FormatEditor({ format, taken, onClose, onSaved }: Readonly<FormatEditorProps>) {
  const t = useT();
  const form = useFormatForm(format, taken, { onSaved, onClose });
  return (
    <RuleDialog
      title={t(format.id ? 'acq.formatEdit' : 'acq.formatNew')}
      hint={t('acq.formatMatchRule')}
      ready={form.ready}
      busy={form.busy}
      onClose={onClose}
      onSave={form.save}
    >
      <Box gap={16}>
        <Notice tone="danger" text={form.error} />
        <RuleName
          label={t('acq.formatName')}
          placeholder={t('acq.formatNameExample')}
          value={form.typed}
          onChange={form.setTyped}
        />
        <Summary conditions={form.conditions} />
        <ConditionList {...form.list} />
      </Box>
    </RuleDialog>
  );
}

function Summary({ conditions }: Readonly<Pick<CustomFormat, 'conditions'>>) {
  const summary = useFormatSummary();
  return (
    <Surface radius="lg" pad="sm" tone="outline">
      <Text variant="meta" color="textMuted">
        {summary(conditions)}
      </Text>
    </Surface>
  );
}

function ConditionList({ rows, hostRef, add, remove, change }: Readonly<ConditionRows>) {
  const t = useT();
  return (
    <Box gap={10}>
      {rows.map(({ id, condition }) => (
        <ConditionRow
          key={id}
          condition={condition}
          removeRef={hostRef(id)}
          onChange={(next) => change(id, next)}
          onRemove={() => remove(id)}
        />
      ))}
      <Button
        ref={hostRef(ADD_BUTTON)}
        variant="ghost"
        size="sm"
        icon="plus"
        block
        label={t('acq.conditionAdd')}
        onPress={add}
      />
    </Box>
  );
}
