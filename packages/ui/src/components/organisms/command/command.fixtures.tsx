import { useState } from 'react';

import { Box } from '#ui/components/atoms/box';

import { Button } from '#ui/components/atoms/button';

import { Kbd } from '#ui/components/atoms/kbd';

import { Text } from '#ui/components/atoms/text';

import { Command } from './command.component';

import { useCommandResults } from './command-context.hook';

import { CommandKeys } from './command-keys.component';

import type { CommandItem } from './command-list';

export const LIBRARY: CommandItem[] = [
  { id: 'films', label: 'Films', group: 'Libraries', icon: 'movie', meta: '412 titles' },
  { id: 'series', label: 'Series', group: 'Libraries', icon: 'device-tv', meta: '78 titles' },
  { id: 'music', label: 'Music', group: 'Libraries', icon: 'music', meta: '2,104 titles' },
  {
    id: 'resume',
    label: 'Resume playback',
    subtitle: 'Dune · 1h12 left',
    group: 'Actions',
    icon: 'player-play',
  },
  { id: 'scan', label: 'Scan the folders', group: 'Actions', icon: 'refresh' },
  { id: 'downloads', label: 'Downloads', group: 'Actions', icon: 'download' },
  { id: 'accounts', label: 'Accounts', group: 'Settings', icon: 'users', keywords: 'profiles' },
  { id: 'playback', label: 'Playback', group: 'Settings', icon: 'settings', keywords: 'bitrate' },
  { id: 'modules', label: 'Modules', group: 'Settings', icon: 'puzzle', keywords: 'extensions' },
  {
    id: 'language',
    label: 'Interface language',
    group: 'Settings',
    icon: 'language',
    flag: 'FR',
    meta: 'Français',
    actions: [{ id: 'language#list', label: 'Open list', icon: 'chevron-right' }],
    items: [
      { id: 'de', label: 'Deutsch', subtitle: 'German', icon: 'language', flag: 'DE', lang: 'de' },
      { id: 'en', label: 'English', icon: 'language', flag: 'GB', lang: 'en' },
      {
        id: 'fr',
        label: 'Français',
        subtitle: 'French',
        icon: 'language',
        flag: 'FR',
        lang: 'fr',
        status: { label: 'Current', tone: 'success' },
      },
    ],
  },
];

export function Tally() {
  const { shown, total } = useCommandResults();
  return (
    <Box row flex justify="flex-end">
      <Text variant="meta" color="textDim">
        {`${shown} of ${total}`}
      </Text>
    </Box>
  );
}

export function Palette() {
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState('films');
  return (
    <Box h={480} p={20} bg="bg" radius="xl" overflow="hidden">
      <Box row align="center" gap={10}>
        <Button
          size="sm"
          variant="outline"
          icon="search"
          label="Search"
          onPress={() => setOpen(true)}
        />
        <CommandKeys />
        <Box flex />
        <Text variant="meta" color="textDim">
          {picked}
        </Text>
      </Box>
      {open ? (
        <Command.Root
          items={LIBRARY}
          selected={picked}
          onSelect={(item) => setPicked(item.id)}
          onClose={() => setOpen(false)}
        >
          <Command.Input label="Search the library" placeholder="Search…" />
          <Command.List />
          <Command.Empty>No results.</Command.Empty>
          <Command.Footer>
            <Kbd icon="arrow-up" />
            <Kbd icon="arrow-down" />
            <Text variant="meta" color="textDim">
              browse
            </Text>
            <Kbd icon="corner-down-left" />
            <Text variant="meta" color="textDim">
              open
            </Text>
            <Tally />
          </Command.Footer>
        </Command.Root>
      ) : null}
    </Box>
  );
}

const noop = () => {};

export function MenuOpener({ items }: Readonly<{ items: readonly CommandItem[] }>) {
  const [open, setOpen] = useState(false);
  return (
    <Box h={480} p={20} bg="bg" radius="xl" overflow="hidden">
      <Box row>
        <Button size="sm" variant="outline" label="Open Menu" onPress={() => setOpen(true)} />
      </Box>
      {open ? (
        <Command.Root items={items} onSelect={noop} onClose={() => setOpen(false)}>
          <Command.Input label="Search commands" placeholder="Type a command or search..." />
          <Command.List />
          <Command.Empty>No results found.</Command.Empty>
        </Command.Root>
      ) : null}
    </Box>
  );
}
