import { useT } from '@kromatv/module-sdk';
import { Box, Button, Divider, Field, Row, Surface } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { RulesTestView } from './judgement-schemas';
import { Notice } from './notice.component';
import { ProfileResult } from './profile-result.component';
import { RulesFacts } from './rules-facts.component';
import { useRulesTest } from './use-rules-test.hook';

export function RulesTestBox() {
  const { view, busy, error, run } = useRulesTest();
  return (
    <Box gap={16}>
      <TestForm busy={busy} onRun={(name, original) => void run(name, original)} />
      <Notice tone="danger" text={error} />
      {view ? <Verdicts view={view} /> : null}
    </Box>
  );
}

interface TestFormProps {
  busy: boolean;
  onRun: (name: string, original: string) => void;
}

function TestForm({ busy, onRun }: Readonly<TestFormProps>) {
  const t = useT();
  const [name, setName] = useState('');
  const [original, setOriginal] = useState('');
  const blank = name.trim() === '';
  const run = () => (blank || busy ? undefined : onRun(name, original));
  return (
    <Row wrap gap={10} align="flex-end">
      <Box flex minW={240}>
        <Field.Root label={t('acq.testName')} size="sm" value={name} onValueChange={setName}>
          <Field.Input icon="flask" placeholder={NAME_EXAMPLE} onSubmit={run} />
        </Field.Root>
      </Box>
      <OriginalLanguage value={original} onChange={setOriginal} onSubmit={run} />
      <Button
        size="sm"
        icon="flask"
        label={t('acq.testRun')}
        loading={busy}
        disabled={blank}
        onPress={run}
      />
    </Row>
  );
}

interface OriginalLanguageProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
}

function OriginalLanguage({ value, onChange, onSubmit }: Readonly<OriginalLanguageProps>) {
  const t = useT();
  return (
    <Box w={160}>
      <Field.Root label={t('acq.testOriginal')} size="sm" value={value} onValueChange={onChange}>
        <Field.Input placeholder="en" onSubmit={onSubmit} />
      </Field.Root>
    </Box>
  );
}

const NAME_EXAMPLE = 'Show.S01E02.MULTi.VFF.2160p.WEB-DL.DV.HEVC-GRP';

function Verdicts({ view }: Readonly<{ view: RulesTestView }>) {
  return (
    <Surface radius="xl" pad="lg">
      <Box gap={16}>
        <RulesFacts facts={view.facts} />
        <Divider color="tint/5" />
        <Box gap={14}>
          {view.profiles.map((verdict) => (
            <ProfileResult key={verdict.profileId} verdict={verdict} />
          ))}
        </Box>
      </Box>
    </Surface>
  );
}
