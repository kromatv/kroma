import { useState } from 'react';

import { Avatar } from '#ui/components/atoms/avatar';
import { Badge } from '#ui/components/atoms/badge';

import { Box } from '#ui/components/atoms/box';

import { IconButton } from '#ui/components/atoms/icon-button';

import { Field } from '#ui/components/molecules/field';
import type { RowGround } from '#ui/components/molecules/list-row';

import { ChoiceList } from './choice-list.component';

export const QUALITIES = [
  { value: 'original', label: 'Original', hint: 'The file as it is, no transcoding' },
  { value: '1080p', label: '1080p', hint: 'Up to 8 Mb/s' },
  { value: '720p', label: '720p', hint: 'Up to 4 Mb/s' },
];

export const LIBRARIES = [
  { value: 'films', label: 'Films' },
  { value: 'series', label: 'Series' },
  { value: 'concerts', label: 'Concerts', hint: 'Scan in progress' },
];

interface Choice {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

interface RadiosProps {
  label: string;
  choices: readonly Choice[];
  start: string;
  ground?: RowGround;
  invalid?: boolean;
}

/** One of several, each row a radio. */
export function Radios({ label, choices, start, ground, invalid }: Readonly<RadiosProps>) {
  const [picked, setPicked] = useState<string | null>(start);
  return (
    <ChoiceList.Root
      label={label}
      value={picked}
      onValueChange={setPicked}
      ground={ground}
      invalid={invalid}
    >
      {choices.map((choice) => (
        <ChoiceList.Item key={choice.value} value={choice.value} disabled={choice.disabled}>
          <ChoiceList.Label>{choice.label}</ChoiceList.Label>
          {choice.hint ? <ChoiceList.Hint>{choice.hint}</ChoiceList.Hint> : null}
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}

export function Single() {
  return <Radios label="Quality" choices={QUALITIES} start="original" />;
}

export function Multiple() {
  const [picked, setPicked] = useState<string[]>(['films']);
  return (
    <ChoiceList.Root mode="multiple" label="Libraries" value={picked} onValueChange={setPicked}>
      {LIBRARIES.map((lib) => (
        <ChoiceList.Item key={lib.value} value={lib.value}>
          <ChoiceList.Label>{lib.label}</ChoiceList.Label>
          {lib.hint ? <ChoiceList.Hint>{lib.hint}</ChoiceList.Hint> : null}
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}

export function WithActions() {
  const [picked, setPicked] = useState<string[]>(['films']);
  return (
    <ChoiceList.Root mode="multiple" label="Libraries" value={picked} onValueChange={setPicked}>
      {LIBRARIES.map((lib) => (
        <ChoiceList.Item
          key={lib.value}
          value={lib.value}
          actions={
            <IconButton
              variant="ghost"
              diameter={32}
              glyph={16}
              icon="trash"
              label={`Remove ${lib.label}`}
            />
          }
        >
          <ChoiceList.Label>{lib.label}</ChoiceList.Label>
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}

export /** A row the plain label-and-hint column could not describe. */
function Composed() {
  const [picked, setPicked] = useState<string[]>(['films']);
  return (
    <ChoiceList.Root mode="multiple" label="Libraries" value={picked} onValueChange={setPicked}>
      {LIBRARIES.map((lib) => (
        <ChoiceList.Item key={lib.value} value={lib.value}>
          <Box row align="center" gap={8}>
            <ChoiceList.Label>{lib.label}</ChoiceList.Label>
            {lib.hint ? <Badge tone="warning">scanning</Badge> : null}
          </Box>
          <ChoiceList.Hint>{lib.hint ?? '128 titles · 1.2 TB'}</ChoiceList.Hint>
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}

const SERVERS = [
  { value: 'plex', label: 'Plex', hint: 'Installs before you sign in', icon: 'server' },
  { value: 'jellyfin', label: 'Jellyfin', hint: 'Already installed', icon: 'server-2' },
] as const;

export function Cards() {
  const [server, setServer] = useState<string | null>('plex');
  return (
    <ChoiceList.Root
      size="md"
      ground="surface"
      label="Server"
      value={server}
      onValueChange={setServer}
    >
      {SERVERS.map((s) => (
        <ChoiceList.Item key={s.value} value={s.value}>
          <ChoiceList.Media name={s.icon} />
          <ChoiceList.Label>{s.label}</ChoiceList.Label>
          <ChoiceList.Hint>{s.hint}</ChoiceList.Hint>
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}

const PEOPLE = ['Ana', 'Ben', 'Camille Roux', 'Dan', 'Eva', 'Marguerite'];

/** Several of the people drawn, the last of them not to be chosen. */
export function Tiles() {
  const [invited, setInvited] = useState<string[]>(['Ben']);
  return (
    <ChoiceList.Root
      mode="multiple"
      layout="tiles"
      label="People"
      value={invited}
      onValueChange={setInvited}
    >
      {PEOPLE.map((name, at) => (
        <ChoiceList.Item key={name} value={name} disabled={at === PEOPLE.length - 1}>
          <ChoiceList.Media>
            <Avatar name={name} size={56} />
          </ChoiceList.Media>
          <ChoiceList.Label>{name}</ChoiceList.Label>
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}

export const SPACING: readonly Choice[] = [
  { value: 'default', label: 'Default', hint: 'Standard spacing for most use cases.' },
  { value: 'comfortable', label: 'Comfortable', hint: 'More space between elements.' },
  { value: 'compact', label: 'Compact', hint: 'Minimal spacing for dense layouts.' },
];

export const PLANS: readonly Choice[] = [
  { value: 'plus', label: 'Plus', hint: 'For individuals and small teams.' },
  { value: 'pro', label: 'Pro', hint: 'For growing businesses.' },
  { value: 'enterprise', label: 'Enterprise', hint: 'For large teams and enterprises.' },
];

export const OPTIONS: readonly Choice[] = [
  { value: 'option1', label: 'Disabled', disabled: true },
  { value: 'option2', label: 'Option 2' },
  { value: 'option3', label: 'Option 3' },
];

export const BILLING: readonly Choice[] = [
  { value: 'monthly', label: 'Monthly ($9.99/month)' },
  { value: 'yearly', label: 'Yearly ($99.99/year)' },
  { value: 'lifetime', label: 'Lifetime ($299.99)' },
];

export const CHANNELS: readonly Choice[] = [
  { value: 'email', label: 'Email only' },
  { value: 'sms', label: 'SMS only' },
  { value: 'both', label: 'Both Email & SMS' },
];

/** The list under a <Field.Root>, which names it and holds its hint. */
export function InField({ hint, ...radios }: Readonly<RadiosProps & { hint: string }>) {
  return (
    <Box w={320} self="center">
      <Field.Root label={radios.label}>
        <Radios {...radios} />
        <Field.Hint>{hint}</Field.Hint>
      </Field.Root>
    </Box>
  );
}
