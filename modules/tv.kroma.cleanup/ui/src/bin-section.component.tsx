import { SettingLine, useT } from '@kromatv/module-sdk';
import { ListRow, Section, Select, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { BinState } from './api.gen';
import { BinDialog } from './bin-dialog.component';
import { useBinProblem } from './use-bin-problem.hook';
import { useBinSettings } from './use-bin-settings.hook';
import { useLiveBin } from './use-live-bin.hook';

const DAYS = [1, 7, 14, 30, 90];

/** Where what is removed waits, and for how long. */
export function BinSection() {
  const t = useT();
  const bin = useLiveBin();
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.acqRecycleBin')}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        <FolderRow bin={bin} />
        <DaysRow days={bin.days} />
      </ListRow.Group>
      <Section.Footer>{t('cleanup.binNote')}</Section.Footer>
    </Section.Root>
  );
}

function FolderRow({ bin }: Readonly<{ bin: BinState }>) {
  const t = useT();
  const problem = useBinProblem(bin);
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      <ListRow.Root label={t('cleanup.binFolder')} onPress={() => setChoosing(true)}>
        <ListRow.Label>{t('cleanup.binFolder')}</ListRow.Label>
        {bin.folder ? <ListRow.Hint>{bin.folder}</ListRow.Hint> : null}
        {problem ? (
          <Text variant="meta" color={bin.problem === 'opening' ? 'textDim' : 'danger'}>
            {problem}
          </Text>
        ) : null}
      </ListRow.Root>
      {choosing ? <BinDialog bin={bin} onClose={() => setChoosing(false)} /> : null}
    </>
  );
}

function DaysRow({ days }: Readonly<{ days: number }>) {
  const t = useT();
  const { save, error } = useBinSettings();
  const choices = DAYS.includes(days) ? DAYS : [...DAYS, days].sort((a, b) => a - b);
  return (
    <SettingLine label={t('admin.acqRecycleDays')} hint={error}>
      <Select.Root
        label={t('admin.acqRecycleDays')}
        value={String(days)}
        onValueChange={(value) => void save({ acqRecycleDays: Number(value) })}
      >
        <Select.Trigger />
        {choices.map((one) => (
          <Select.Item key={one} value={String(one)} label={String(one)} />
        ))}
      </Select.Root>
    </SettingLine>
  );
}
