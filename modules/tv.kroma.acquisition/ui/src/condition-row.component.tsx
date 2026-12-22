import { useT } from '@kromatv/module-sdk';
import { Box, Icon, IconButton, Row, Select, Surface } from '@kromatv/ui/kit';
import type { Ref } from 'react';
import type { View } from 'react-native';
import { conditionTypeOf, retypeCondition } from './condition-draft';
import { Labelled } from './condition-fields.component';
import { CONDITION_MODES, MODE_LABEL, modeOf, withMode } from './condition-mode';
import { ConditionValue } from './condition-value.component';
import { CONDITION_TYPES, type Condition } from './rules-schemas';
import { Segments } from './segments.component';

const TYPE_W = 190;
const MODE_W = 280;

interface ConditionEdit {
  condition: Condition;
  onChange: (next: Condition) => void;
}

interface ConditionRowProps extends ConditionEdit {
  removeRef?: Ref<View>;
  onRemove: () => void;
}

export function ConditionRow({ removeRef, onRemove, ...edit }: Readonly<ConditionRowProps>) {
  const t = useT();
  const name = t(`acq.condition.${edit.condition.type}`);
  return (
    <Surface radius="lg" pad="sm" tone="outline">
      <Row wrap gap={10} align="flex-end">
        <WeightPicker {...edit} />
        <TypePicker {...edit} />
        <ConditionValue {...edit} />
        <IconButton
          ref={removeRef}
          control="sm"
          radius="sm"
          variant="ghost"
          label={t('acq.conditionRemoveOf', { name })}
          onPress={onRemove}
        >
          <Icon name="trash" size={16} color="dangerHover" thickness={2.2} />
        </IconButton>
      </Row>
    </Surface>
  );
}

function WeightPicker({ condition, onChange }: Readonly<ConditionEdit>) {
  const t = useT();
  return (
    <Box w={MODE_W}>
      <Labelled label={t('acq.conditionWeight')}>
        <Segments
          label={t('acq.conditionWeight')}
          options={CONDITION_MODES}
          value={modeOf(condition)}
          labelOf={(mode) => t(MODE_LABEL[mode])}
          size="sm"
          stretch
          onPick={(mode) => onChange(withMode(condition, mode))}
        />
      </Labelled>
    </Box>
  );
}

function TypePicker({ condition, onChange }: Readonly<ConditionEdit>) {
  const t = useT();
  return (
    <Box w={TYPE_W}>
      <Labelled label={t('acq.conditionType')}>
        <Select.Root
          label={t('acq.conditionType')}
          value={condition.type}
          onValueChange={(next) => onChange(retypeCondition(condition, conditionTypeOf(next)))}
        >
          <Select.Trigger size="sm" block />
          {CONDITION_TYPES.map((type) => (
            <Select.Item key={type} value={type} label={t(`acq.condition.${type}`)} />
          ))}
        </Select.Root>
      </Labelled>
    </Box>
  );
}
