import { useState } from 'react';

import { Box } from '#ui/components/atoms/box';

import { Text } from '#ui/components/atoms/text';

import { ChoiceList } from '#ui/components/molecules/choice-list';
import { Field } from '#ui/components/molecules/field';
import type { RowGround } from '#ui/components/molecules/list-row';
import { Table, type TableColumn } from '#ui/components/organisms/table';

import { Checkbox } from './checkbox.component';

export function Demo({ size }: Readonly<{ size?: 'sm' | 'tv' }>) {
  const [subs, setSubs] = useState(true);
  const [audio, setAudio] = useState(false);
  const all = subs && audio;
  const some = subs || audio;
  return (
    <Box gap={14}>
      <Box row align="center" gap={10}>
        <Checkbox
          size={size}
          label="Select all"
          checked={all}
          indeterminate={some && !all}
          onCheckedChange={(next) => {
            setSubs(next);
            setAudio(next);
          }}
        />
        <Text variant="body">Select all</Text>
      </Box>
      <Box row align="center" gap={10} ms={22}>
        <Checkbox size={size} label="Subtitles" checked={subs} onCheckedChange={setSubs} />
        <Text variant="body" color="textMuted">
          Subtitles
        </Text>
      </Box>
      <Box row align="center" gap={10} ms={22}>
        <Checkbox size={size} label="Audio tracks" checked={audio} onCheckedChange={setAudio} />
        <Text variant="body" color="textMuted">
          Audio tracks
        </Text>
      </Box>
    </Box>
  );
}

interface Check {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

interface ChecksProps {
  label: string;
  items: readonly Check[];
  start?: readonly string[];
  ground?: RowGround;
  invalid?: boolean;
}

const NONE: readonly string[] = [];

/** Checkbox rows, each row the control: a <ChoiceList> that picks several. */
export function Checks({ label, items, start = NONE, ground, invalid }: Readonly<ChecksProps>) {
  const [picked, setPicked] = useState<string[]>([...start]);
  return (
    <ChoiceList.Root
      mode="multiple"
      label={label}
      value={picked}
      onValueChange={setPicked}
      ground={ground}
      invalid={invalid}
    >
      {items.map((item) => (
        <ChoiceList.Item key={item.value} value={item.value} disabled={item.disabled}>
          <ChoiceList.Label>{item.label}</ChoiceList.Label>
          {item.hint ? <ChoiceList.Hint>{item.hint}</ChoiceList.Hint> : null}
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}

export const TERMS: Check = { value: 'terms', label: 'Accept terms and conditions' };

export const NOTIFICATIONS: Check = {
  value: 'notifications',
  label: 'Enable notifications',
  disabled: true,
};

export function Fields() {
  return (
    <Box w={384} self="center" gap={8}>
      <Checks
        label="Terms"
        start={['agreed']}
        items={[
          TERMS,
          { ...TERMS, value: 'agreed', hint: 'By clicking this checkbox, you agree to the terms.' },
          NOTIFICATIONS,
        ]}
      />
      <Checks
        label="Notifications"
        ground="surface"
        items={[
          {
            value: 'notifications',
            label: 'Enable notifications',
            hint: 'You can enable or disable notifications at any time.',
          },
        ]}
      />
    </Box>
  );
}

const DESKTOP: readonly Check[] = [
  { value: 'hard-disks', label: 'Hard disks' },
  { value: 'external-disks', label: 'External disks' },
  { value: 'cds', label: 'CDs, DVDs, and iPods' },
  { value: 'servers', label: 'Connected servers' },
];

export function Group() {
  return (
    <Box w={384} self="center">
      <Field.Root label="Show these items on the desktop:">
        <Checks label="Desktop items" items={DESKTOP} start={['hard-disks', 'external-disks']} />
        <Field.Hint>Select the items you want to show on the desktop.</Field.Hint>
      </Field.Root>
    </Box>
  );
}

const PEOPLE = [
  { id: '1', name: 'Sarah Chen', email: 'sarah.chen@example.com', role: 'Admin' },
  { id: '2', name: 'Marcus Rodriguez', email: 'marcus.rodriguez@example.com', role: 'User' },
  { id: '3', name: 'Priya Patel', email: 'priya.patel@example.com', role: 'User' },
  { id: '4', name: 'David Kim', email: 'david.kim@example.com', role: 'Editor' },
];

const COLUMNS: readonly TableColumn[] = [{ width: 48 }, { flex: 1 }, { flex: 2 }, { width: 96 }];

type Picked = Readonly<{ picked: readonly string[]; setPicked: (next: string[]) => void }>;

function MembersHeader({ picked, setPicked }: Picked) {
  const all = picked.length === PEOPLE.length;
  return (
    <Table.Header>
      <Table.Row>
        <Table.Cell>
          <Checkbox
            label="Select all"
            checked={all}
            indeterminate={picked.length > 0 && !all}
            onCheckedChange={(next) => setPicked(next ? PEOPLE.map((row) => row.id) : [])}
          />
        </Table.Cell>
        <Table.Cell>Name</Table.Cell>
        <Table.Cell>Email</Table.Cell>
        <Table.Cell>Role</Table.Cell>
      </Table.Row>
    </Table.Header>
  );
}

function MemberRow({ row, picked, setPicked }: Picked & { row: (typeof PEOPLE)[number] }) {
  const on = picked.includes(row.id);
  return (
    <Table.Row selected={on}>
      <Table.Cell>
        <Checkbox
          label={`Select ${row.name}`}
          checked={on}
          onCheckedChange={() =>
            setPicked(on ? picked.filter((id) => id !== row.id) : [...picked, row.id])
          }
        />
      </Table.Cell>
      <Table.Cell>{row.name}</Table.Cell>
      <Table.Cell>{row.email}</Table.Cell>
      <Table.Cell>{row.role}</Table.Cell>
    </Table.Row>
  );
}

export function InTable() {
  const [picked, setPicked] = useState<readonly string[]>(['1']);
  return (
    <Table.Root label="Members" columns={COLUMNS}>
      <MembersHeader picked={picked} setPicked={setPicked} />
      <Table.Body>
        {PEOPLE.map((row) => (
          <MemberRow key={row.id} row={row} picked={picked} setPicked={setPicked} />
        ))}
      </Table.Body>
    </Table.Root>
  );
}
