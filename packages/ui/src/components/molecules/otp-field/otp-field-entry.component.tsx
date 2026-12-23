import { useEffect, useRef } from 'react';
import { Pressable, TextInput } from 'react-native';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { a11yState } from '#ui/lib/a11y/a11y';
import { NO_ZOOM_FONT_SIZE } from '#ui/lib/field/field-shell';
import { REGEXP_ONLY_DIGITS } from './otp-field-control';

const SMS_CODE = {
  autoComplete: 'one-time-code',
  textContentType: 'oneTimeCode',
  importantForAutofill: 'yes',
} as const;

const NO_AUTOFILL = {
  autoComplete: 'off',
  textContentType: 'none',
  importantForAutofill: 'no',
} as const;

interface OtpCode {
  value: string;
  maxLength: number;
  pattern: string;
  disabled: boolean;
  type: (text: string) => void;
}

interface OtpEntryProps {
  code: OtpCode;
  label?: string;
  invalid: boolean;
  autoFocus?: boolean;
  smsAutofill?: boolean;
  onFocus: () => void;
  onBlur: () => void;
}

const told = ({ code, label, invalid, smsAutofill, ...entry }: Readonly<OtpEntryProps>) => ({
  ...entry,
  ...(smsAutofill ? SMS_CODE : NO_AUTOFILL),
  ...a11yState({ invalid }),
  accessibilityLabel: label,
  value: code.value,
  onChangeText: code.type,
  maxLength: code.maxLength,
  editable: !code.disabled,
  inputMode: code.pattern === REGEXP_ONLY_DIGITS ? ('numeric' as const) : ('text' as const),
});

// A rejected code is checked with the row disabled, and iOS drops the keyboard
// when an entry stops being editable. Only a field that asked for the focus
// takes it back, so a screen stacking several codes is left alone.
function useFocusKept({ autoFocus, code: { disabled } }: Readonly<OtpEntryProps>) {
  const input = useRef<TextInput>(null);
  useEffect(() => {
    if (autoFocus && !disabled) {
      input.current?.focus();
    }
  }, [autoFocus, disabled]);
  return input;
}

/** The one entry that owns the code, laid over the slots: transparent rather
 *  than hidden, so it can still be pasted into, autofilled and typed in. */
function OtpEntry(props: Readonly<OtpEntryProps>) {
  const s = useStyles(sDefinition);
  const input = useFocusKept(props);
  return (
    <>
      <TextInput
        ref={input}
        {...told(props)}
        keyboardType="number-pad"
        autoCorrect={false}
        autoCapitalize="characters"
        spellCheck={false}
        caretHidden
        style={s.entry}
      />
      {/* UIKit never hit-tests a view at alpha 0, so on iOS this is what makes
          the whole row the control. */}
      <Pressable
        accessible={false}
        tabIndex={-1}
        disabled={props.code.disabled}
        onPress={() => input.current?.focus()}
        style={s.hit}
      />
    </>
  );
}

const sDefinition = styles({
  entry: {
    absolute: true,
    start: 0,
    top: 0,
    w: '100%',
    h: '100%',
    opacity: 0,
    p: 0,
    borderWidth: 0,
    outlineWidth: 0,
    color: 'transparent',
    fontSize: NO_ZOOM_FONT_SIZE,
    z: 1,
  },
  hit: { absolute: true, start: 0, top: 0, w: '100%', h: '100%' },
});

export type { OtpCode };
export { OtpEntry };
