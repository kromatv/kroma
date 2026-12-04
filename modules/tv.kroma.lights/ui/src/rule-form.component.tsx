import { useT } from '@kromatv/module-sdk';
import { Box, Button, Field, Select, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type HueGroup, type NewRule, useAddRule } from './api.gen';
import { EVENTS, eventName } from './rule-text';

const BRIGHTNESS = 'brightness';

interface Draft {
  event: string;
  action: string;
  brightness: string;
  seconds: string;
}

type Change = (fields: Partial<Draft>) => void;

const BLANK: Draft = { event: '', action: BRIGHTNESS, brightness: '100', seconds: '3' };

function ruleOf(draft: Draft, room: string, group: HueGroup): NewRule {
  const scene = group.scenes.find((one) => one.id === draft.action);
  return {
    room,
    event: draft.event,
    light: group.id,
    lightName: group.name,
    scene: scene?.id ?? null,
    sceneName: scene?.name ?? null,
    brightness: scene ? null : Number(draft.brightness),
    seconds: Number(draft.seconds),
  };
}

export function RuleForm({ room, group }: Readonly<{ room: string; group: HueGroup }>) {
  const t = useT();
  const add = useAddRule();
  const [draft, setDraft] = useState(BLANK);
  const change: Change = (fields) => setDraft((was) => ({ ...was, ...fields }));

  return (
    <Box gap={12} mt={16}>
      <Moment draft={draft} change={change} />
      <Effect draft={draft} change={change} group={group} />
      <Button
        label={t('lights.addRule')}
        icon="plus"
        variant="glass"
        size="sm"
        onPress={() => void add.run(ruleOf(draft, room, group))}
        disabled={add.busy || draft.event === ''}
      />
      {add.error ? (
        <Text variant="meta" color="danger">
          {t('lights.badRule')}
        </Text>
      ) : null}
    </Box>
  );
}

function Moment({ draft, change }: Readonly<{ draft: Draft; change: Change }>) {
  const t = useT();

  return (
    <Field.Root label={t('lights.when')} size="sm">
      <Select.Root
        label={t('lights.when')}
        placeholder={t('lights.pickEvent')}
        value={draft.event}
        onValueChange={(event) => change({ event })}
      >
        <Select.Trigger size="sm" block />
        {EVENTS.map((one) => (
          <Select.Item key={one} value={one} label={eventName(t, one)} />
        ))}
      </Select.Root>
    </Field.Root>
  );
}

function Effect({
  draft,
  change,
  group,
}: Readonly<{ draft: Draft; change: Change; group: HueGroup }>) {
  const t = useT();

  return (
    <>
      <EffectPicker action={draft.action} change={change} group={group} />
      {draft.action === BRIGHTNESS ? (
        <Amount
          label={t('lights.brightness')}
          value={draft.brightness}
          onChange={(brightness) => change({ brightness })}
        />
      ) : null}
      <Amount
        label={t('lights.seconds')}
        value={draft.seconds}
        onChange={(seconds) => change({ seconds })}
      />
    </>
  );
}

function EffectPicker({
  action,
  change,
  group,
}: Readonly<{ action: string; change: Change; group: HueGroup }>) {
  const t = useT();

  return (
    <Field.Root label={t('lights.then')} size="sm">
      <Select.Root
        label={t('lights.then')}
        value={action}
        onValueChange={(next) => change({ action: next })}
      >
        <Select.Trigger size="sm" block />
        <Select.Item value={BRIGHTNESS} label={t('lights.setBrightness')} />
        {group.scenes.map((one) => (
          <Select.Item
            key={one.id}
            value={one.id}
            label={t('lights.sceneNamed', { scene: one.name })}
          />
        ))}
      </Select.Root>
    </Field.Root>
  );
}

function Amount({
  label,
  value,
  onChange,
}: Readonly<{ label: string; value: string; onChange: (value: string) => void }>) {
  return (
    <Field.Root label={label} size="sm" value={value} onValueChange={onChange}>
      <Field.Input type="number" />
    </Field.Root>
  );
}
