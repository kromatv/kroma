import { useT } from '@kromatv/module-sdk';
import { Box, Row, Select } from '@kromatv/ui/kit';
import { useState } from 'react';
import { Entry, Labelled } from './condition-fields.component';
import { isLanguagePreset, LANGUAGE_PRESETS } from './language-presets';
import { NOT_LISTED } from './not-listed';

interface ConditionLanguageProps {
  label: string;
  value: string;
  onPick: (next: string) => void;
}

export function ConditionLanguage({ label, value, onPick }: Readonly<ConditionLanguageProps>) {
  const t = useT();
  const [listed, setListed] = useState(isLanguagePreset(value));
  const pick = (next: string) => {
    setListed(next !== NOT_LISTED);
    onPick(next === NOT_LISTED ? '' : next);
  };
  return (
    <Row wrap gap={10} align="flex-end">
      <Box w={230}>
        <LanguageSelect label={label} value={listed ? value : NOT_LISTED} onPick={pick} />
      </Box>
      {listed ? null : (
        <Box w={150}>
          <Entry label={t('acq.conditionTag')} placeholder="pt-BR" value={value} onPick={onPick} />
        </Box>
      )}
    </Row>
  );
}

function LanguageSelect({ label, value, onPick }: Readonly<ConditionLanguageProps>) {
  const t = useT();
  return (
    <Labelled label={label}>
      <Select.Root label={label} value={value} onValueChange={onPick}>
        <Select.Trigger size="sm" block />
        {LANGUAGE_PRESETS.map((preset) => (
          <Select.Item key={preset.value} value={preset.value} label={t(preset.labelKey)} />
        ))}
        <Select.Item value={NOT_LISTED} label={t('acq.langOther')} />
      </Select.Root>
    </Labelled>
  );
}
