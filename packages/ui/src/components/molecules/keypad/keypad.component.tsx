import {
  type StyleDecl,
  type StyleScope,
  sharedStyle,
  styles,
  svFor,
  useStyleScope,
} from '#ui/core';

// Each row is a <FocusRegion> in a grid <FocusColumn>, which keeps the column on a vertical press.
// Without it Down from 3 went to 4.

import { NavigatorNode } from '@kromatv/spatial-nav/react';
import type { Ref } from 'react';
import { Box } from '#ui/components/atoms/box';
import { type FocusHandle, Focusable } from '#ui/components/atoms/focusable';
import { useFrostCoat } from '#ui/components/atoms/frost';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';

import { HAND } from '#ui/lib/pointer/cursor';
import { keyFace } from '#ui/lib/field/field-shell';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useTDefault } from '#ui/services/i18n';
import { useTypedDigits } from './use-typed-digits.hook';

// Required behind a guard: a television has no haptics and the browser no module, and `await
// import()` throws in Metro's dev builds.

const gapOf = (gap: number, scope: StyleScope) => sharedStyle(`keypad:gap:${gap}`, { gap }, scope);
function loadHaptics(): { selectionAsync: () => Promise<void> } | null {
  try {
    return require('expo-haptics');
  } catch {
    return null;
  }
}
const haptics = loadHaptics();

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

const DELETE = 'delete';

type KeyKind = 'digit' | 'delete';
type KeypadSize = 'tv' | 'compact';

const keypadVariants = svFor<{ root: StyleDecl; label: StyleDecl }>()({
  slots: {
    root: { ...keyFace.root, radius: '2xl' },
    label: keyFace.label,
  },
  variants: {
    kind: {
      digit: { label: { text: 'subheading' } },
      delete: {},
    },
    size: {
      tv: { root: { w: 88, h: 72 } },
      // As large as four rows can be and still leave the viewfinder above them on the shortest
      // phone.
      compact: { root: { w: 80, h: 64 } },
    },
  },
  defaults: { kind: 'digit', size: 'tv' },
});

const GAP = { tv: 13, compact: 10 } as const;

interface KeypadProps {
  onDigit: (digit: string) => void;
  onDelete: () => void;
  /** `tv` is a remote's pad, read across a room. `compact` is a thumb's, for a
   *  phone, where the pad shares the screen with everything else. */
  size?: KeypadSize;
  /** Takes the screen's focus on mount, landing on the 1 key. On by default:
   *  a PIN screen has nowhere else worth starting. */
  autoFocus?: boolean;
  /** Ignore presses (a code is being checked, a lockout is counting down). */
  disabled?: boolean;
  /** Focuses the 1 key on demand, for a pad that opens after its screen has settled. */
  focusHandle?: Ref<FocusHandle>;
}

function Keypad({
  onDigit,
  onDelete,
  size = 'tv',
  autoFocus = true,
  disabled,
  focusHandle,
}: Readonly<KeypadProps>) {
  const scope = useStyleScope();

  const t = useTDefault();
  const gap = GAP[size];
  const padRow = [s.padRow, { gap }];
  // One stable handler, or all eleven keys draw again with every digit.
  const press = useStableCallback((value: string) => {
    void haptics?.selectionAsync();
    if (value === DELETE) {
      onDelete();
    } else {
      onDigit(value);
    }
  });
  useTypedDigits({ onDigit, onDelete, disabled });
  return (
    <FocusColumn grid style={[HAND, s.pad, gapOf(gap, scope)]}>
      {ROWS.map((row) => (
        <FocusRegion key={row.join('')} style={padRow}>
          {row.map((d) => (
            <PadKey
              key={d}
              value={d}
              label={d}
              size={size}
              disabled={disabled}
              autoFocus={autoFocus && d === '1'}
              focusHandle={d === '1' ? focusHandle : undefined}
              onPress={press}
            />
          ))}
        </FocusRegion>
      ))}
      <FocusRegion style={padRow}>
        {/* Keeps 0 under the centre column on screen, and in the navigator, where the node takes
            the row's first index without the focus. */}
        <PadSpacer size={size} />
        <PadKey value="0" label="0" size={size} disabled={disabled} onPress={press} />
        {/* Named by a word: a screen reader says the backspace character as "erase to the left", or
            not at all. */}
        <PadKey
          value={DELETE}
          label={t('common.delete')}
          kind="delete"
          size={size}
          disabled={disabled}
          onPress={press}
        />
      </FocusRegion>
    </FocusColumn>
  );
}

interface PadKeyProps {
  value: string;
  label: string;
  kind?: KeyKind;
  size: KeypadSize;
  disabled?: boolean;
  autoFocus?: boolean;
  focusHandle?: Ref<FocusHandle>;
  onPress: (value: string) => void;
}

function PadKey({
  value,
  label,
  kind = 'digit',
  size,
  disabled,
  autoFocus,
  focusHandle,
  onPress,
}: Readonly<PadKeyProps>) {
  const frost = useFrostCoat(keypadVariants({ kind, size }).root);
  return (
    <Focusable
      onPress={() => onPress(value)}
      label={label}
      disabled={disabled}
      autoFocus={autoFocus}
      focusHandle={focusHandle}
      focusScale={1.08}
      sv={keypadVariants}
      vars={{ kind, size }}
      style={frost.style}
    >
      {(state) => (
        <>
          {frost.layerFor(state.slots.root)}
          {kind === 'delete' ? (
            <Icon name="backspace" size={30} thickness={1.8} color="textMuted" />
          ) : (
            <Text style={state.slots.label}>{label}</Text>
          )}
        </>
      )}
    </Focusable>
  );
}

function PadSpacer({ size }: Readonly<{ size: KeypadSize }>) {
  return (
    <NavigatorNode>
      {size === 'compact' ? <Box w={80} h={64} /> : <Box w={88} h={72} />}
    </NavigatorNode>
  );
}

const s = styles({
  pad: {},
  padRow: { row: true },
});

export type { KeypadProps };
export { Keypad, keypadVariants };
