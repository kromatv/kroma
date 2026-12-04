import { useT } from '@kromatv/module-sdk';
import { Box, Button, Field, Row, Select, Surface, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  type HueGroup,
  type Placed,
  type Rule,
  useCinema,
  useGroups,
  useList,
  useRemoveRule,
  useRules,
} from './api.gen';
import { RuleForm } from './rule-form.component';
import { ruleText } from './rule-text';

function roomsOf(devices: readonly Placed[]): string[] {
  const rooms = devices.flatMap((device) => (device.room ? [device.room] : []));
  return [...new Set(rooms)].sort((a, b) => a.localeCompare(b));
}

export function HueRules() {
  const t = useT();
  const lights = useGroups();
  const rules = useRules();
  const rooms = roomsOf(useList());

  if (!lights.reachable) {
    return (
      <Text variant="meta" color="warning">
        {t('lights.bridgeUnreachable')}
      </Text>
    );
  }
  if (rooms.length === 0) {
    return (
      <Text variant="meta" color="textDim">
        {t('lights.noRooms')}
      </Text>
    );
  }
  return rooms.map((room) => (
    <RoomRules
      key={room}
      room={room}
      groups={lights.groups}
      rules={rules.filter((rule) => rule.room === room)}
    />
  ));
}

function RoomRules({
  room,
  groups,
  rules,
}: Readonly<{ room: string; groups: readonly HueGroup[]; rules: readonly Rule[] }>) {
  const [light, setLight] = useState(rules[0]?.light ?? '');
  const group = groups.find((one) => one.id === light);

  return (
    <Surface elevated border="border" pad="none" px={22} py={20} mb={12}>
      <Text variant="cardTitle" mb={12}>
        {room}
      </Text>
      <LightPicker groups={groups} light={light} onPick={setLight} />
      {group ? <RoomActions room={room} group={group} /> : null}
      <RuleList rules={rules} />
    </Surface>
  );
}

function LightPicker({
  groups,
  light,
  onPick,
}: Readonly<{ groups: readonly HueGroup[]; light: string; onPick: (light: string) => void }>) {
  const t = useT();

  return (
    <Field.Root label={t('lights.light')} size="sm">
      <Select.Root
        label={t('lights.light')}
        placeholder={t('lights.pickLight')}
        value={light}
        onValueChange={onPick}
      >
        <Select.Trigger size="sm" block />
        {groups.map((one) => (
          <Select.Item key={one.id} value={one.id} label={one.name} />
        ))}
      </Select.Root>
    </Field.Root>
  );
}

function RoomActions({ room, group }: Readonly<{ room: string; group: HueGroup }>) {
  const t = useT();
  const cinema = useCinema();

  return (
    <Box mt={16}>
      <Text variant="meta" color="textDim" mb={12}>
        {t('lights.cinemaHint')}
      </Text>
      <Button
        label={t('lights.useCinema')}
        icon="movie"
        variant="glass"
        size="sm"
        onPress={() => void cinema.run({ room, light: group.id, lightName: group.name })}
        disabled={cinema.busy}
      />
      <RuleForm room={room} group={group} />
    </Box>
  );
}

function RuleList({ rules }: Readonly<{ rules: readonly Rule[] }>) {
  const t = useT();
  const remove = useRemoveRule();
  if (rules.length === 0) {
    return (
      <Text variant="meta" color="textDim" mt={16}>
        {t('lights.noRules')}
      </Text>
    );
  }
  return rules.map((rule) => (
    <Row key={rule.id} gap={12} mt={12}>
      <Box flex={1}>
        <Text variant="meta">{ruleText(t, rule)}</Text>
      </Box>
      <Button
        label={t('lights.removeRule')}
        icon="trash"
        variant="ghost"
        size="sm"
        onPress={() => void remove.run({ id: rule.id })}
        disabled={remove.busy}
      />
    </Row>
  ));
}
