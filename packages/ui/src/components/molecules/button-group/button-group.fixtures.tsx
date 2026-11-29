import { Box } from '#ui/components/atoms/box';

import { Button } from '#ui/components/atoms/button';

import { IconButton } from '#ui/components/atoms/icon-button';

import { Text } from '#ui/components/atoms/text';

import { TextField } from '#ui/components/atoms/text-field';

import { ButtonGroup } from './button-group.component';

export function Caption({ children }: Readonly<{ children: string }>) {
  return (
    <Text variant="overline" color="textDim">
      {children}
    </Text>
  );
}

export function Split() {
  return (
    <ButtonGroup.Root label="Subscription">
      <Button label="Follow" />
      <ButtonGroup.Separator />
      <IconButton variant="primary" icon="chevron-down" label="More options" />
    </ButtonGroup.Root>
  );
}

export function Segmented() {
  return (
    <Box gap={20}>
      <Box gap={10}>
        <Caption>md</Caption>
        <ButtonGroup.Root label="View">
          <Button variant="outline" label="Grid" active />
          <Button variant="outline" label="List" />
          <Button variant="outline" label="Detail" />
        </ButtonGroup.Root>
      </Box>
      <Box gap={10}>
        <Caption>sm</Caption>
        <ButtonGroup.Root label="View" size="sm">
          <Button variant="outline" label="Grid" active />
          <Button variant="outline" label="List" />
          <Button variant="outline" label="Detail" />
        </ButtonGroup.Root>
      </Box>
    </Box>
  );
}

export function Chips() {
  return (
    <Box gap={20}>
      <ButtonGroup.Root label="Server address">
        <ButtonGroup.Addon>https://</ButtonGroup.Addon>
        <Button variant="glass" label="kroma" />
        <ButtonGroup.Addon>.tv</ButtonGroup.Addon>
      </ButtonGroup.Root>
      <ButtonGroup.Root label="Maximum bitrate">
        <IconButton variant="glass" icon="minus" label="Lower the bitrate" />
        <ButtonGroup.Addon>8 Mb/s</ButtonGroup.Addon>
        <IconButton variant="glass" icon="plus" label="Raise the bitrate" />
      </ButtonGroup.Root>
    </Box>
  );
}

export function Borderless() {
  return (
    <ButtonGroup.Root label="Clipboard" size="sm">
      <Button label="Copy" />
      <ButtonGroup.Separator />
      <Button label="Paste" />
    </ButtonGroup.Root>
  );
}

export function SplitAdd() {
  return (
    <ButtonGroup.Root label="Create">
      <Button label="Button" />
      <ButtonGroup.Separator />
      <IconButton variant="primary" icon="plus" label="Add" />
    </ButtonGroup.Root>
  );
}

export function SearchEntry() {
  return (
    <Box w={320}>
      <ButtonGroup.Root label="Search">
        <TextField flex={1} minW={0} type="search" placeholder="Search..." physicalKeyboard />
        <IconButton variant="glass" icon="search" label="Search" />
      </ButtonGroup.Root>
    </Box>
  );
}

const SIZES = [
  { size: 'sm', first: 'Small' },
  { size: 'md', first: 'Default' },
  { size: 'tv', first: 'Large' },
] as const;

export function Sizes() {
  return (
    <Box gap={24}>
      {SIZES.map(({ size, first }) => (
        <ButtonGroup.Root key={size} label={`${first} button group`} size={size}>
          <Button variant="glass" label={first} />
          <Button variant="glass" label="Button" />
          <Button variant="glass" label="Group" />
          <IconButton variant="glass" icon="plus" label="Add" />
        </ButtonGroup.Root>
      ))}
    </Box>
  );
}

export function WithEntry() {
  return (
    <Box gap={20} w={460}>
      <ButtonGroup.Root label="Server address">
        <TextField flex={1} minW={0} icon="world-search" placeholder="kroma.local:4040" />
        <Button label="Connect" />
      </ButtonGroup.Root>
      <ButtonGroup.Root label="Share link" size="sm">
        <ButtonGroup.Addon>https://</ButtonGroup.Addon>
        <TextField flex={1} minW={0} defaultValue="kroma.tv/i/8f2ad1" readOnly selectOnFocus />
        <IconButton variant="glass" icon="copy" label="Copy link" />
      </ButtonGroup.Root>
    </Box>
  );
}

export function Vertical() {
  return (
    <ButtonGroup.Root orientation="vertical" label="Media controls">
      <IconButton variant="glass" icon="plus" label="Increase" />
      <IconButton variant="glass" icon="minus" label="Decrease" />
    </ButtonGroup.Root>
  );
}

export function Toolbar() {
  return (
    <ButtonGroup.Root label="Toolbar">
      <ButtonGroup.Root label="Zoom">
        <IconButton variant="glass" icon="zoom-out" label="Zoom out" />
        <IconButton variant="glass" icon="zoom-in" label="Zoom in" />
      </ButtonGroup.Root>
      <ButtonGroup.Root label="View">
        <IconButton variant="glass" icon="layout-grid" label="Grid" />
        <IconButton variant="glass" icon="list" label="List" />
        <IconButton variant="glass" icon="table" label="Table" />
      </ButtonGroup.Root>
      <ButtonGroup.Root label="Settings">
        <IconButton variant="glass" icon="settings" label="Settings" />
      </ButtonGroup.Root>
    </ButtonGroup.Root>
  );
}
