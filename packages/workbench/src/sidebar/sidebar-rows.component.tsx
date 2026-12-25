// Each is a `Focusable`, so the tree works with a remote.

import { Box, CommandKeys, Focusable, Icon, IconButton, styles, sv, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { glyphFor } from '../story/registry';

function Brand({
  brand,
  title,
  count,
  onClose,
}: Readonly<{ brand?: ReactNode; title: string; count: number; onClose?: () => void }>) {
  return (
    <Box row align="center" gap={10} px={16} pt={16} pb={14}>
      {brand}
      <Box>
        <Text variant="meta" color="accent" style={s.brand}>
          {title}
        </Text>
        <Text variant="meta" color="textDim" style={s.tally}>
          {`${count} components`}
        </Text>
      </Box>
      <Box flex />
      {onClose ? (
        <IconButton
          variant="ghost"
          diameter={CLOSE_BOX}
          radius="sm"
          label="Close component list"
          ring={false}
          focusScale={1}
          onPress={onClose}
        >
          <Icon name="x" size={16} color="textMuted" />
        </IconButton>
      ) : null}
    </Box>
  );
}

function SearchButton({ onPress }: Readonly<{ onPress: () => void }>) {
  return (
    <Focusable label="Search components" ring={false} onPress={onPress} style={s.search}>
      <Icon name="search" size={15} color="textDim" />
      <Text variant="meta" color="textDim" style={s.searchInk}>
        Search
      </Text>
      <Box flex />
      <CommandKeys />
    </Focusable>
  );
}

function Branch({
  label,
  count,
  open,
  onPress,
}: Readonly<{ label: string; count: number; open: boolean; onPress: () => void }>) {
  return (
    <Focusable
      label={`${open ? 'Collapse' : 'Expand'} ${label}`}
      ring={false}
      onPress={onPress}
      expanded={open}
      sv={treeRow}
      vars={{ kind: 'group' }}
      style={s.branchRow}
    >
      {({ slots }) => (
        <>
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={14} color="textDim" />
          <Icon name={glyphFor(label)} size={15} color={open ? 'accent' : 'textDim'} />
          <Text variant="meta" style={slots.label} lines={1}>
            {label}
          </Text>
          <Box flex />
          <Text variant="meta" color="textDim" style={s.count}>
            {count}
          </Text>
        </>
      )}
    </Focusable>
  );
}

function Leaf({
  name,
  active,
  onPress,
}: Readonly<{ name: string; active: boolean; onPress: () => void }>) {
  return (
    <Focusable
      label={name}
      ring={false}
      onPress={onPress}
      sv={treeRow}
      vars={{ active }}
      style={s.leafRow}
    >
      {({ slots }) => (
        <>
          <Box w={1} h={16} bg={active ? 'transparent' : 'border'} me={7} shrink={0} />
          <Text variant="body" style={slots.label} lines={1}>
            {name}
          </Text>
        </>
      )}
    </Focusable>
  );
}

const INDENT = 12;

const CLOSE_BOX = 30;

const s = styles({
  search: {
    row: true,
    align: 'center',
    gap: 9,
    px: 10,
    py: 8,
    radius: 'sm',
    border: 'border',
    bg: 'surface2',
    ':focus': { border: 'borderStrong' },
  },
  brand: { fontWeight: '700', fontSize: 13 },
  tally: { fontSize: 10.5 },
  searchInk: { fontSize: 12.5 },
  count: { fontSize: 10.5 },
  branchRow: { ms: 8 },
  leafRow: { ms: 8 + INDENT },
});
const treeRow = sv({
  slots: {
    root: {
      row: true,
      align: 'center',
      gap: 6,
      px: 8,
      py: 6,
      radius: 'sm',
      ':focus': { bg: 'white/6' },
    },
    label: { fontSize: 13.5, color: 'textMuted' },
  },
  variants: {
    kind: {
      group: {
        label: { fontSize: 11.5, letterSpacing: 0.5, textTransform: 'uppercase', color: 'text' },
      },
      story: {},
    },
    active: {
      true: {
        root: { bg: 'accent', ':focus': { bg: 'accent' } },
        label: { color: 'accentInk', fontWeight: '700' },
      },
    },
  },
  defaults: { kind: 'story', active: false },
});

export { Branch, Brand, Leaf, SearchButton };
