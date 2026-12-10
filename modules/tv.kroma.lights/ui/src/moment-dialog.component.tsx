import { useT } from '@kromatv/module-sdk';
import { Box, Dialog, Field, Row, SegmentGroup, Select, Slider, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type HueGroup, type NewRule, type Rule, useAddRule, useRemoveRule } from './api.gen';
import { draftOf, effectOf, type Moment, type MomentDraft, ruleOf, SECONDS } from './moment-draft';
import { momentName } from './rule-text';

type Change = (fields: Partial<MomentDraft>) => void;

interface DraftProps {
  draft: MomentDraft;
  change: Change;
}

interface MomentDialogProps {
  moment: Moment;
  current: readonly Rule[];
  onClose: () => void;
}

/** Chooses what a room's lights do at one moment of a title, and keeps it as
 *  the one rule of that moment: the rules in `current` are replaced. */
export function MomentDialog({ moment, current, onClose }: Readonly<MomentDialogProps>) {
  const t = useT();
  const [draft, setDraft] = useState(() => draftOf(current[0], moment.group));
  const change: Change = (fields) => setDraft((was) => ({ ...was, ...fields }));
  const keep = useKeep(current, onClose);

  return (
    <Dialog.Root
      open
      onClose={onClose}
      title={momentName(t, moment.event)}
      description={t('lights.momentHint', { light: moment.group.name })}
    >
      <Box gap={22}>
        <EffectFields draft={draft} change={change} group={moment.group} />
        {keep.failed ? <Refused /> : null}
      </Box>
      <Dialog.Footer>
        <Dialog.Actions
          cancelLabel={t('lights.cancel')}
          onCancel={onClose}
          confirmLabel={t('lights.save')}
          onConfirm={() => void keep.save(ruleOf(draft, moment))}
          busy={keep.busy}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

function Refused() {
  const t = useT();
  return (
    <Text variant="meta" color="danger">
      {t('lights.badRule')}
    </Text>
  );
}

function EffectFields({ draft, change, group }: Readonly<DraftProps & { group: HueGroup }>) {
  return (
    <>
      <EffectChoice draft={draft} change={change} group={group} />
      {draft.effect === 'dim' ? <Brightness draft={draft} change={change} /> : null}
      {draft.effect === 'scene' ? (
        <ScenePicker draft={draft} change={change} group={group} />
      ) : null}
      <Transition draft={draft} change={change} />
    </>
  );
}

function useKeep(current: readonly Rule[], onClose: () => void) {
  const add = useAddRule();
  const remove = useRemoveRule();
  const save = async (rule: NewRule) => {
    if (await add.run(rule)) {
      await Promise.all(current.map((old) => remove.run({ id: old.id })));
      onClose();
    }
  };
  return { save, busy: add.busy || remove.busy, failed: Boolean(add.error) };
}

function EffectChoice({ draft, change, group }: Readonly<DraftProps & { group: HueGroup }>) {
  const t = useT();
  const pick = (value: string) => {
    const effect = effectOf(value);
    if (effect) {
      change({ effect });
    }
  };

  return (
    <SegmentGroup.Root label={t('lights.effect')} value={draft.effect} onValueChange={pick}>
      <SegmentGroup.Item value="dim" icon="sun-low">
        <SegmentGroup.Label>{t('lights.effectDim')}</SegmentGroup.Label>
      </SegmentGroup.Item>
      {group.scenes.length > 0 ? (
        <SegmentGroup.Item value="scene" icon="palette">
          <SegmentGroup.Label>{t('lights.effectScene')}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ) : null}
      <SegmentGroup.Item value="off" icon="bulb-off">
        <SegmentGroup.Label>{t('lights.effectOff')}</SegmentGroup.Label>
      </SegmentGroup.Item>
    </SegmentGroup.Root>
  );
}

function Brightness({ draft, change }: Readonly<DraftProps>) {
  const t = useT();
  const slide = ([brightness]: readonly number[]) => {
    if (brightness !== undefined) {
      change({ brightness });
    }
  };

  return (
    <Box gap={12}>
      <Row justify="space-between" align="center">
        <Text variant="label">{t('lights.brightness')}</Text>
        <Text variant="label" color="accent">
          {t('lights.percent', { value: draft.brightness })}
        </Text>
      </Row>
      <Slider
        label={t('lights.brightness')}
        value={[draft.brightness]}
        min={1}
        max={100}
        step={1}
        onValueChange={slide}
      />
    </Box>
  );
}

function ScenePicker({ draft, change, group }: Readonly<DraftProps & { group: HueGroup }>) {
  const t = useT();
  return (
    <Field.Root label={t('lights.scene')}>
      <Select.Root
        label={t('lights.scene')}
        value={draft.scene}
        onValueChange={(scene) => change({ scene })}
      >
        <Select.Trigger block />
        {group.scenes.map((one) => (
          <Select.Item key={one.id} value={one.id} label={one.name} />
        ))}
      </Select.Root>
    </Field.Root>
  );
}

function Transition({ draft, change }: Readonly<DraftProps>) {
  const t = useT();
  const pick = (value: string) => {
    const seconds = SECONDS.find((one) => String(one) === value);
    if (seconds !== undefined) {
      change({ seconds });
    }
  };

  return (
    <Box gap={10}>
      <Text variant="label">{t('lights.transition')}</Text>
      <SegmentGroup.Root
        label={t('lights.transition')}
        value={String(draft.seconds)}
        onValueChange={pick}
      >
        {SECONDS.map((seconds) => (
          <SegmentGroup.Item key={seconds} value={String(seconds)}>
            <SegmentGroup.Label>
              {seconds === 0 ? t('lights.instantly') : t('lights.secondsShort', { seconds })}
            </SegmentGroup.Label>
          </SegmentGroup.Item>
        ))}
      </SegmentGroup.Root>
    </Box>
  );
}
