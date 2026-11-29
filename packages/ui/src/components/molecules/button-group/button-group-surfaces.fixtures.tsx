import { type ReactNode, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import type { IconName } from '#ui/components/atoms/icon';
import { IconButton } from '#ui/components/atoms/icon-button';
import { TextField } from '#ui/components/atoms/text-field';
import { Field } from '#ui/components/molecules/field';
import { InputGroup } from '#ui/components/molecules/input-group';
import { Tooltip } from '#ui/components/molecules/tooltip';
import { Menu } from '#ui/components/organisms/menu';
import { Popover } from '#ui/components/organisms/popover';
import { Select } from '#ui/components/organisms/select';
import { ButtonGroup } from './button-group.component';

const noop = () => {};

interface Entry {
  icon: IconName;
  label: string;
}

const READ: readonly Entry[] = [
  { icon: 'mail-check', label: 'Mark as Read' },
  { icon: 'archive', label: 'Archive' },
];

const LATER: readonly Entry[] = [
  { icon: 'clock', label: 'Snooze' },
  { icon: 'calendar-plus', label: 'Add to Calendar' },
  { icon: 'filter', label: 'Add to List' },
];

const CONVERSATION: readonly Entry[] = [
  { icon: 'volume-off', label: 'Mute Conversation' },
  { icon: 'check', label: 'Mark as Read' },
  { icon: 'alert-triangle', label: 'Report Conversation' },
  { icon: 'user-x', label: 'Block User' },
  { icon: 'share', label: 'Share Conversation' },
  { icon: 'copy', label: 'Copy Conversation' },
];

const CURRENCIES = [
  { label: 'US Dollar', value: '$' },
  { label: 'Euro', value: '€' },
  { label: 'British Pound', value: '£' },
];

export function MailActions() {
  return (
    <ButtonGroup.Root label="Message">
      <ButtonGroup.Root label="Navigation">
        <IconButton variant="glass" icon="arrow-left" label="Go Back" />
      </ButtonGroup.Root>
      <ButtonGroup.Root label="Triage">
        <Button variant="glass" label="Archive" />
        <Button variant="glass" label="Report" />
      </ButtonGroup.Root>
      <ButtonGroup.Root label="Later">
        <Button variant="glass" label="Snooze" />
        <MoreOptions />
      </ButtonGroup.Root>
    </ButtonGroup.Root>
  );
}

function entries(list: readonly Entry[]) {
  return list.map(({ icon, label }) => (
    <Menu.Item key={label} icon={icon} onSelect={noop}>
      {label}
    </Menu.Item>
  ));
}

function MoreOptions() {
  return (
    <Menu.Root label="More Options" presentation="panel">
      <Menu.Trigger variant="glass" icon="dots" />
      <Menu.Group>{entries(READ)}</Menu.Group>
      <Menu.Separator />
      <Menu.Group>
        {entries(LATER)}
        <Menu.Submenu label="Label As..." icon="tag">
          <Menu.Group defaultValue="personal">
            <Menu.Item value="personal">Personal</Menu.Item>
            <Menu.Item value="work">Work</Menu.Item>
            <Menu.Item value="other">Other</Menu.Item>
          </Menu.Group>
        </Menu.Submenu>
      </Menu.Group>
      <Menu.Separator />
      <Menu.Item icon="trash" tone="danger" onSelect={noop}>
        Trash
      </Menu.Item>
    </Menu.Root>
  );
}

export function FollowMenu() {
  return (
    <ButtonGroup.Root label="Conversation">
      <Button variant="glass" label="Follow" />
      <Menu.Root label="More options" presentation="panel">
        <Menu.Trigger variant="glass" icon="chevron-down" />
        {entries(CONVERSATION)}
        <Menu.Separator />
        <Menu.Item icon="trash" tone="danger" onSelect={noop}>
          Delete Conversation
        </Menu.Item>
      </Menu.Root>
    </ButtonGroup.Root>
  );
}
export function CurrencyAmount() {
  return (
    <ButtonGroup.Root label="Payment">
      <ButtonGroup.Root label="Currency">
        <Select.Root label="Currency" defaultValue="$" presentation="panel">
          <Select.Trigger />
          {CURRENCIES.map((currency) => (
            <Select.Item key={currency.value} value={currency.value} note={currency.label}>
              {currency.value}
            </Select.Item>
          ))}
        </Select.Root>
      </ButtonGroup.Root>
      <ButtonGroup.Root label="Amount">
        <TextField w={160} type="number" placeholder="10.00" physicalKeyboard />
        <IconButton variant="glass" icon="arrow-right" label="Send" />
      </ButtonGroup.Root>
    </ButtonGroup.Root>
  );
}

export function CopilotTask() {
  return (
    <ButtonGroup.Root label="Copilot">
      <Button variant="glass" icon="robot" label="Copilot" />
      <Popover.Root label="Start a new task with Copilot" presentation="panel">
        <Popover.Trigger asChild>
          <IconButton variant="glass" icon="chevron-down" label="Open Popover" />
        </Popover.Trigger>
        <Popover.Popup align="end" width="sm">
          <Popover.Header>
            <Popover.Title>Start a new task with Copilot</Popover.Title>
            <Popover.Subtitle>Describe your task in natural language.</Popover.Subtitle>
          </Popover.Header>
          <Field.Root label="Task Description" hideLabel>
            <Field.Textarea placeholder="I need to..." physicalKeyboard />
            <Field.Hint>Copilot will open a pull request for review.</Field.Hint>
          </Field.Root>
        </Popover.Popup>
      </Popover.Root>
    </ButtonGroup.Root>
  );
}

function Composer({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ButtonGroup.Root label="Message">
      <ButtonGroup.Root label="Attach">
        <IconButton variant="glass" icon="plus" label="Add" />
      </ButtonGroup.Root>
      <ButtonGroup.Root label="Compose">
        <Box w={300}>
          <InputGroup.Root label="Message">{children}</InputGroup.Root>
        </Box>
      </ButtonGroup.Root>
    </ButtonGroup.Root>
  );
}

export function MessageEntry() {
  return (
    <Composer>
      <InputGroup.Input placeholder="Send a message..." physicalKeyboard />
      <InputGroup.Addon align="inline-end">
        <InputGroup.IconButton icon="microphone" label="Voice Mode" />
      </InputGroup.Addon>
    </Composer>
  );
}

export function VoiceMessage() {
  const [voice, setVoice] = useState(false);
  return (
    <Composer>
      <InputGroup.Input
        placeholder={voice ? 'Record and send audio...' : 'Send a message...'}
        readOnly={voice}
        physicalKeyboard
      />
      <InputGroup.Addon align="inline-end">
        <Tooltip label="Voice Mode">
          <InputGroup.IconButton
            icon="microphone"
            label="Voice Mode"
            active={voice}
            pressed={voice}
            onPress={() => setVoice((now) => !now)}
          />
        </Tooltip>
      </InputGroup.Addon>
    </Composer>
  );
}
