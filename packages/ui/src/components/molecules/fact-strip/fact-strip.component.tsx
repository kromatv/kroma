import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { ScrollArea } from '#ui/components/atoms/scroll-area';
import { Text } from '#ui/components/atoms/text';
import { useResponsive } from '#ui/core';
import { childKey, directChildren } from '#ui/lib/parts/parts';

interface FactStripRootProps {
  /** The `Item`s, with a rule drawn between two of them. */
  children?: ReactNode;
}

function Root({ children }: Readonly<FactStripRootProps>) {
  const scrolls = useResponsive(SCROLLS);
  const line = (
    <Box row align="stretch">
      {directChildren(children).map((item, at) => (
        <Box key={childKey(item, at)} row grow={1} shrink={0} align="stretch">
          {at > 0 ? <Box w={1} my={4} bg="border" /> : null}
          {item}
        </Box>
      ))}
    </Box>
  );
  return scrolls ? <ScrollArea orientation="horizontal">{line}</ScrollArea> : line;
}

const SCROLLS = { base: true, md: false };

/** One fact: its `Label`, and its `Value` under it. */
function Item({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box grow={1} minW={112} px={14} gap={6} align="center">
      {children}
    </Box>
  );
}

/** What the fact is about. */
function Label(props: Readonly<{ children: ReactNode }>) {
  return <Text variant="overline" color="textDim" lines={1} {...props} />;
}

interface FactStripValueProps {
  /** A glyph before the words, for a fact that has a face of its own. */
  icon?: IconName;
  children: ReactNode;
}

/** The fact itself, in a word or two. */
function Value({ icon, children }: Readonly<FactStripValueProps>) {
  return (
    <Box row gap={6} align="center" minH={24}>
      {icon ? <Icon name={icon} size={18} color="glyph" /> : null}
      <Text variant="label" lines={1}>
        {children}
      </Text>
    </Box>
  );
}

/**
 * The few facts that settle a choice, side by side on one line under a title.
 * Where the line is wider than the screen it scrolls sideways.
 *
 * ```tsx
 * <FactStrip.Root>
 *   <FactStrip.Item>
 *     <FactStrip.Label>Category</FactStrip.Label>
 *     <FactStrip.Value icon="download">Downloads</FactStrip.Value>
 *   </FactStrip.Item>
 *   <FactStrip.Item>
 *     <FactStrip.Label>Size</FactStrip.Label>
 *     <FactStrip.Value>997 KB</FactStrip.Value>
 *   </FactStrip.Item>
 * </FactStrip.Root>
 * ```
 */
const FactStrip = { Root, Item, Label, Value };

export type { FactStripRootProps, FactStripValueProps };
export { FactStrip };
