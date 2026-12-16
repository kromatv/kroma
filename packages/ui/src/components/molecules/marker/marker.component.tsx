import { Children, type ReactNode } from 'react';
import { Animated } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { motion } from '#ui/core/tokens';
import { useLoop } from '#ui/lib/motion/loop.hook';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partContext } from '#ui/lib/parts/part-context';
import { sortParts } from '#ui/lib/parts/parts';

/** How a marker sits in the thread: a line of its own (`inline`), the same with
 *  a rule under it (`border`), or a label between two rules (`separator`). */
type MarkerVariant = 'inline' | 'border' | 'separator';

type MarkerOrientation = 'horizontal' | 'vertical';

const GLYPH = 16;

const SHIMMER_MS = motion.duration.slow * 4;

const [MarkerContext, useMarker] = partContext<{ lit: boolean }>('Marker.Root');

const LIT = { lit: true };

const DIM = { lit: false };

interface MarkerRootProps {
  /** Defaults to `inline`. */
  variant?: MarkerVariant;
  /** `vertical` stacks the `Media` over the words. Defaults to `horizontal`. */
  orientation?: MarkerOrientation;
  /** Announced as it changes, for a marker of work in progress: `role="status"`. */
  live?: boolean;
  /** Breathes the words while they stream in. */
  shimmer?: boolean;
  /** Given, the marker is one focus stop that runs it: a revert, a checkpoint. */
  onPress?: () => void;
  /** A destination outside the app: the marker is a link to it. */
  href?: string;
  /** Names a pressable marker and draws nothing; defaults to its plain text. */
  label?: string;
  /** The words, with a <Marker.Media> placed before them wherever it is written. */
  children: ReactNode;
}

type FaceProps = Pick<MarkerRootProps, 'variant' | 'orientation' | 'shimmer' | 'children'> & {
  lit: boolean;
};

function Rule() {
  return <Box flex h={1} bg="border" />;
}

function Words({ shimmer, lit, children }: Readonly<Omit<FaceProps, 'variant' | 'orientation'>>) {
  const pulse = useLoop('pulse', SHIMMER_MS, shimmer === true);
  const ink = lit ? 'text' : 'textMuted';
  return (
    <Animated.View style={pulse}>
      {Children.map(children, (child) =>
        typeof child === 'string' ? (
          <Text variant="meta" color={ink}>
            {child}
          </Text>
        ) : (
          child
        ),
      )}
    </Animated.View>
  );
}

function Face({ variant, orientation, shimmer, lit, children }: Readonly<FaceProps>) {
  const [media, words] = sortParts(children, Media);
  const separator = variant === 'separator';
  const vertical = orientation === 'vertical';
  return (
    <MarkerContext value={lit ? LIT : DIM}>
      <Box gap={12}>
        <Box
          row={!vertical}
          align="center"
          justify={separator || vertical ? 'center' : undefined}
          gap={8}
          py={4}
        >
          {separator ? <Rule /> : null}
          {media}
          <Words shimmer={shimmer} lit={lit}>
            {words}
          </Words>
          {separator ? <Rule /> : null}
        </Box>
        {variant === 'border' ? <Box h={1} bg="border" /> : null}
      </Box>
    </MarkerContext>
  );
}

function Root({ live = false, onPress, href, label, ...face }: Readonly<MarkerRootProps>) {
  if (onPress === undefined && href === undefined) {
    return (
      <Box role={live ? 'status' : undefined}>
        <Face {...face} lit={false} />
      </Box>
    );
  }
  return (
    <Box asChild radius="sm">
      <Focusable
        onPress={onPress}
        href={href}
        role={href === undefined ? 'button' : 'link'}
        label={label ?? nameOf(face.children)}
      >
        {(state) => <Face {...face} lit={state.hovered || state.focused} />}
      </Focusable>
    </Box>
  );
}

interface MarkerMediaProps {
  /** A glyph from the icon set, sized and coloured to the words. */
  name?: IconName;
  /** Media the kit cannot size from a name, such as a <Spinner size={16} />. */
  children?: ReactNode;
}

/** The mark before the words. Decorative: assistive tech reads the words. */
function Media({ name, children }: Readonly<MarkerMediaProps>) {
  const { lit } = useMarker('Media');
  return (
    <Box aria-hidden>
      {name === undefined ? (
        children
      ) : (
        <Icon name={name} size={GLYPH} color={lit ? 'text' : 'textDim'} />
      )}
    </Box>
  );
}

/**
 * A line of the conversation that is no message: a status, a system note, a
 * labelled break. It reads quieter than a bubble, and is pressed only when it
 * says it can be.
 *
 * ```tsx
 * <Marker.Root live shimmer>
 *   <Marker.Media>
 *     <Spinner size={16} />
 *   </Marker.Media>
 *   Thinking...
 * </Marker.Root>
 * ```
 */
const Marker = { Root, Media };

export type { MarkerMediaProps, MarkerOrientation, MarkerRootProps, MarkerVariant };
export { Marker };
