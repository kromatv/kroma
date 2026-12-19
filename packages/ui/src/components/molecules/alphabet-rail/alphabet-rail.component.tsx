import { fontSizes as textSizes } from '#ui/core/tokens';
// The A-Z fast-scroll rail beside a long alphabetical list: a vertical capsule
// of letters whose amber lens covers the stretch currently on screen, with a
// bubble echoing the letter under a scrubbing finger. The lens moves with the
// NavPill's motion: it is the same "lens travels to the current section" idea
// turned vertical.
//
// The Root walks its direct <AlphabetRail.Item> children once - the same shape
// <ListRow> takes - because a scrub is a hit test over POSITIONS, and a letter
// cannot know where it sits in a rail it cannot see.

import { type ReactNode, useRef } from 'react';
import { type StyleProp, useWindowDimensions, type View, type ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Frost, useFloatsOnGlass } from '#ui/components/atoms/frost';
import { partsOf } from '#ui/lib/parts/parts';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import {
  AlphabetRailContext,
  type AlphabetRailState,
  type LetterRange,
  PAD,
} from './alphabet-rail-context';
import { Item } from './alphabet-rail-item.component';
import { Bubble, Lens, lensFor } from './alphabet-rail-lens';
import { clampNum, type Slot, useLetterScrub } from './use-letter-scrub.hook';

type AlphabetRailSize = 'sm' | 'md';

// A thumb's pitch: rows a finger can land on, and the whole alphabet under six
// hundred points so it clears a phone's tab bar.
const HAND = { rowH: 21, fontSize: textSizes.caption } as const;

const UNLIT = [-1, -1] as const;

const CAPSULE = {
  solid: { bg: 'surface1/78', border: 'borderStrong', glass: null },
  glass: {
    bg: 'transparent',
    border: 'transparent',
    glass: (
      <Frost floats>
        <Box absolute top={0} end={0} bottom={0} start={0} radius="pill" />
      </Frost>
    ),
  },
} as const;

function slotsOf(children: ReactNode): Slot[] {
  return partsOf(children, Item).map(({ props }) => ({
    value: props.value,
    present: props.disabled !== true,
  }));
}

function rangeIndices(
  slots: readonly Slot[],
  range: LetterRange | undefined,
): readonly [number, number] {
  if (!range) {
    return UNLIT;
  }
  const first = slots.findIndex((slot) => slot.value === range.first);
  const last = slots.findIndex((slot) => slot.value === range.last);
  return first < 0 || last < first ? UNLIT : [first, last];
}

const litBetween = (first: number, last: number): [number, number] | null =>
  first < 0 ? null : [first, last];

interface AlphabetRailRootProps {
  /** Accessible name of the rail. */
  label: string;
  /** `sm` fixes the rows to a thumb's pitch; `md` (the default) scales them
   *  with the window, up to a 10-foot cap. */
  size?: AlphabetRailSize;
  /** The stretch of buckets whose sections are on screen: where the lens sits.
   *  It is the HOST's scroll, not the rail's own state. */
  range?: LetterRange;
  onJump: (letter: string) => void;
  style?: StyleProp<ViewStyle>;
  /** Only a DIRECT <AlphabetRail.Item> child takes a row. */
  children: ReactNode;
}

/** The vertical sibling of the NavPill: a glass capsule of letters, an amber
 * lens over the letters on screen, and (under a finger or pointer drag) a
 * bubble naming the letter being scrubbed to. The host owns the list and the
 * scroll; the rail only reports jumps. */
function Root({
  label,
  size = 'md',
  range,
  onJump,
  style,
  children,
}: Readonly<AlphabetRailRootProps>) {
  // Rows scale with the viewport so the full alphabet always fits, capped
  // where the letters stop gaining legibility.
  const { height: winH } = useWindowDimensions();
  const rowH = size === 'sm' ? HAND.rowH : Math.round(clampNum(19, winH * 0.03, 31));
  const fontSize = size === 'sm' ? HAND.fontSize : Math.round(clampNum(12, winH * 0.019, 17));

  const slots = slotsOf(children);

  const rail = useRef<View>(null);
  const { bubble, panHandlers } = useLetterScrub(rail, slots, rowH, onJump);

  // Not `useEffectEvent`: React returns a new closure from that on every render,
  // so every letter's `onPress` would move and the whole rail would rebuild
  // under a lens that only touched three of them.
  const jump = useStableCallback(onJump);
  const onGlass = useFloatsOnGlass();
  const face = onGlass ? CAPSULE.glass : CAPSULE.solid;
  const [first, last] = rangeIndices(slots, range);
  const lit = litBetween(first, last);
  const context: AlphabetRailState = {
    indexOf: (value) => slots.findIndex((slot) => slot.value === value),
    lit,
    onGlass,
    rowH,
    fontSize,
    jump,
  };

  return (
    <AlphabetRailContext value={context}>
      <Box
        ref={rail}
        {...panHandlers}
        accessibilityLabel={label}
        radius="pill"
        border={face.border}
        bg={face.bg}
        p={PAD}
        style={style}
      >
        {face.glass}
        <Lens box={lit ? lensFor(lit, rowH) : null} chase={bubble !== null} />
        {children}
        {bubble ? <Bubble letter={bubble.letter} y={bubble.y} /> : null}
      </Box>
    </AlphabetRailContext>
  );
}

/**
 * The fast-scroll rail for a long alphabetical list.
 *
 * ```tsx
 * <AlphabetRail.Root label="A-Z" range={visible} onJump={scrollToLetter}>
 *   {TITLE_LETTERS.map((letter) => (
 *     <AlphabetRail.Item
 *       key={letter}
 *       value={letter}
 *       disabled={!inView.has(letter)}
 *       label={t('browse.jumpToLetter', { letter })}
 *     />
 *   ))}
 * </AlphabetRail.Root>
 * ```
 */
const AlphabetRail = { Root, Item };

export type { AlphabetItemProps } from './alphabet-rail-item.component';
export type { AlphabetRailRootProps, AlphabetRailSize, LetterRange };
export { AlphabetRail };
