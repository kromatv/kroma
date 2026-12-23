// <OtpField>: the one-time-code entry, as a row of individual character slots.
// Replaces the web client's `input-otp` (a hidden <input> plus a render prop),
// a shape that can't exist on Apple TV: one off-screen TextInput owns the text
// here (so paste, SMS autofill and hardware typing keep working), while on a
// television there is no hidden input at all: the on-screen keypad feeds
// `onValueChange`, as <PinField> does.
//
// The parts follow shadcn's InputOTP anatomy (Root / Group / Slot / Separator)
// and the same `maxLength`, `pattern`, `onComplete` and REGEXP_* names, so a
// ported screen reads unchanged.
//
// Sibling: <PinField> is the masked-dots spelling of the same job, for a
// 10-foot secret PIN, and it is built out of these parts.

import { Children, isValidElement, type ReactNode, useEffect, useMemo } from 'react';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { type ChangeDetails, useControl } from '#ui/lib/control';
import { useFocusWithin } from '#ui/lib/focus/focus-within.hook';
import { useCompleteOnce } from '#ui/lib/field/use-complete-once.hook';
import { otpFieldControl } from './otp-field-control';
import { OtpFieldContext, type OtpFieldState, OtpGroupStartContext } from './otp-field-context';
import { type OtpCode, OtpEntry } from './otp-field-entry.component';
import { Group, Separator, SLOT_GAP, Slot } from './otp-field-parts.component';
import type { OtpSize } from './otp-field-variants';

interface OtpFieldRootProps extends Omit<BoxProps, 'children' | 'onChange'> {
  /** How many characters make a code. shadcn's name for the same prop. */
  maxLength?: number;
  /** Present: you own the value (controlled). Absent: the field runs itself. */
  value?: string;
  defaultValue?: string;
  /** Told before the code changes; `details.cancel()` keeps it as it was. */
  onValueChange?: (next: string, details: ChangeDetails) => void;
  /** Fired once, the instant the last slot fills. Auto-submit belongs here. */
  onComplete?: (code: string) => void;
  /** Which characters are allowed, tested per character rather than against
   *  the whole value, so a pasted code with stray spaces is cleaned rather
   *  than rejected outright. Use one of the REGEXP_* constants; defaults to
   *  digits only. */
  pattern?: string;
  disabled?: boolean;
  /** Show dots instead of the characters, for a secret PIN. */
  mask?: boolean;
  /** Paint every slot's edge red: the last code was rejected. */
  invalid?: boolean;
  size?: OtpSize;
  /** True when the shell has a real keyboard: mounts the off-screen entry so
   *  the code can be typed, pasted or autofilled. False (a television) leaves
   *  the slots presentational and expects `onValueChange` from a keypad. */
  physicalKeyboard?: boolean;
  /** Offer the platform's SMS one-time-code autofill. Off by default: a code
   *  that arrives by text message is the only thing it can fill, and iOS pays
   *  for the offer with a suggestion bar wedged above the keyboard. A pairing
   *  code read off a television and a profile PIN are neither of them SMS, so
   *  the bar would be a permanent ornament over a four-digit field. */
  smsAutofill?: boolean;
  autoFocus?: boolean;
  label?: string;
  /** The <OtpField.Group> and <OtpField.Separator> parts, in the order they are
   *  drawn. Only a DIRECT Group child is given its place in the code. Left out,
   *  the row is one group of `maxLength` slots. */
  children?: ReactNode;
}

interface Face extends Omit<OtpFieldState, 'at' | 'disabled'> {
  focused: boolean;
}

// The caret follows the focus: of several codes on one screen, only the one that
// would take the keystroke blinks.
function useSlots({ value, maxLength, disabled }: OtpCode, face: Readonly<Face>) {
  const { size, mask, invalid, focused } = face;
  const caretAt = focused && !disabled ? value.length : -1;
  return useMemo<OtpFieldState>(
    () => ({
      size,
      mask,
      invalid,
      disabled,
      at: (index) => ({
        char: value[index] ?? null,
        active: index === Math.min(value.length, maxLength - 1),
        caret: index === caretAt,
      }),
    }),
    [size, mask, invalid, disabled, value, maxLength, caretAt],
  );
}

function useCode({ onComplete, ...props }: Readonly<OtpFieldRootProps>) {
  const [code, box] = useControl(otpFieldControl, props);
  const report = useCompleteOnce(code.maxLength, onComplete);
  useEffect(() => report(code.value), [code.value, report]);
  return { code, box };
}

function Root({
  mask = false,
  invalid = false,
  size = 'md',
  physicalKeyboard = false,
  smsAutofill,
  autoFocus,
  label,
  children,
  ...props
}: Readonly<OtpFieldRootProps>) {
  const { code, box } = useCode(props);
  const { focused, ...within } = useFocusWithin();
  const slots = useSlots(code, { size, mask, invalid, focused });
  // The name rides the entry. A keypad shell mounts none, so there the row has it.
  const named = physicalKeyboard ? null : ({ role: 'group', accessibilityLabel: label } as const);
  return (
    <OtpFieldContext value={slots}>
      <Box row align="center" gap={SLOT_GAP} {...named} {...box}>
        {physicalKeyboard ? (
          <OtpEntry {...within} {...{ code, label, invalid, autoFocus, smsAutofill }} />
        ) : null}
        {placed(children ?? oneGroup(code.maxLength))}
      </Box>
    </OtpFieldContext>
  );
}

// Yoga has no `order` and a context cannot be read backwards, so the Root walks
// its direct children once and tells each group where in the code it starts.
function placed(children: ReactNode): ReactNode {
  let start = 0;
  return Children.map(children, (child) => {
    if (!isValidElement(child) || child.type !== Group) {
      return child;
    }
    const at = start;
    start += Children.count((child.props as { children?: ReactNode }).children);
    return <OtpGroupStartContext value={at}>{child}</OtpGroupStartContext>;
  });
}

// The unbroken row, for a code nobody asked to arrange. A bare element rather
// than a fragment: `placed` reads the Root's DIRECT children, and a fragment
// around the group would hide it and leave it at zero.
function oneGroup(maxLength: number): ReactNode {
  return (
    <Group>
      {Array.from({ length: maxLength }, (_, at) => `slot-${at}`).map((key) => (
        <Slot key={key} />
      ))}
    </Group>
  );
}

const OtpField = { Root, Group, Slot, Separator };

export type { OtpSlot } from './otp-field-context';
export { useOtpSlot } from './otp-field-context';
export type { OtpGroupProps } from './otp-field-parts.component';
export { otpVariants } from './otp-field-variants';
export type { OtpFieldRootProps, OtpSize };
export {
  REGEXP_ONLY_CHARS,
  REGEXP_ONLY_DIGITS,
  REGEXP_ONLY_DIGITS_AND_CHARS,
} from './otp-field-control';
export { OtpField };
