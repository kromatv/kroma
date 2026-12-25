import { SettingLine, useT } from '@kromatv/module-sdk';
import { Row, Select, Switch } from '@kromatv/ui/kit';
import { type RuledLibrary, useRemoveRule, useSetRule } from './api.gen';
import { useRefresh } from './use-refresh.hook';

const NO_RULE = 'none';
const DAYS = [7, 14, 30, 60, 90, 180, 365];

function choicesWith(days: number | null | undefined): number[] {
  return days && !DAYS.includes(days) ? [...DAYS, days].sort((a, b) => a - b) : DAYS;
}

function useRuleEdit({ id, days, paused }: RuledLibrary) {
  const write = useSetRule();
  const remove = useRemoveRule();
  const refresh = useRefresh();
  const pick = async (value: string) => {
    await (value === NO_RULE
      ? remove.run({ library: id })
      : write.run({ library: id, days: Number(value), paused }));
    await refresh();
  };
  const pause = async () => {
    await write.run({ library: id, days: days ?? 0, paused: !paused });
    await refresh();
  };
  return { pick, pause, error: write.error ?? remove.error };
}

/** The rule of one library: after how many days, and whether it is at work. */
export function RuleRow({ library }: Readonly<{ library: RuledLibrary }>) {
  const t = useT();
  const { name, days, paused } = library;
  const { pick, pause, error } = useRuleEdit(library);
  return (
    <SettingLine label={name} hint={error ?? (days && paused ? t('cleanup.paused') : null)}>
      <Row gap={12} align="center" justify="flex-end">
        <DaysPick library={library} onPick={(value) => void pick(value)} />
        {days ? (
          <Switch
            label={t('cleanup.ruleOn', { library: name })}
            checked={!paused}
            onCheckedChange={() => void pause()}
          />
        ) : null}
      </Row>
    </SettingLine>
  );
}

interface DaysPickProps {
  library: RuledLibrary;
  onPick: (value: string) => void;
}

function DaysPick({ library: { name, days }, onPick }: Readonly<DaysPickProps>) {
  const t = useT();
  return (
    <Select.Root
      label={t('cleanup.ruleOf', { library: name })}
      value={days ? String(days) : NO_RULE}
      onValueChange={onPick}
    >
      <Select.Trigger />
      <Select.Item value={NO_RULE} label={t('cleanup.noRule')} />
      {choicesWith(days).map((one) => (
        <Select.Item key={one} value={String(one)} label={t('cleanup.afterDays', { count: one })} />
      ))}
    </Select.Root>
  );
}
