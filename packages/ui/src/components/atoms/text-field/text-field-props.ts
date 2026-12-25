import type { ReactNode, RefObject } from 'react';
import type { StyleProp, TextInput, TextInputProps, TextStyle } from 'react-native';
import type { BoxProps } from '#ui/components/atoms/box';
import type { IconName } from '#ui/components/atoms/icon';
import type { ChangeDetails } from '#ui/lib/control';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { type PropNames, without } from '#ui/lib/parts/without';

interface TextSelection {
  start: number;
  end: number;
}

type TextFieldType = 'text' | 'email' | 'password' | 'url' | 'search' | 'number';

interface FieldProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (next: string, details: ChangeDetails) => void;
  type?: TextFieldType;
  onSubmit?: () => void;
  /** After the entry takes focus. A shell drawn AROUND this field (see
   *  <InputGroup>) paints the focus state the entry itself gives up. */
  onFocus?: () => void;
  /** After the entry loses focus: the commit point of a save-on-blur field. */
  onBlur?: () => void;
  /** The entry itself, for a caller that has to focus it from outside: give it
   *  a ref and the field uses it instead of its own. */
  entryRef?: RefObject<TextInput | null>;
  placeholder?: string;
  icon?: IconName;
  trailing?: ReactNode;
  physicalKeyboard?: boolean;
  autoFocus?: boolean;
  /** Explicit override; normally derived from `type`. */
  keyboardType?: 'default' | 'url' | 'email-address';
  /** Explicit override; normally derived from `type`. A registration form's
   *  password field says `new-password` here, or the browser's manager fills
   *  the CURRENT password into it and never offers to generate one. */
  autoComplete?: NonNullable<TextInputProps['autoComplete']>;
  invalid?: boolean;
  /** A value to read and copy, not to change: the entry still focuses and
   *  still selects, so a share link can be picked up with the keyboard. */
  readOnly?: boolean;
  /** Select the whole value when the entry takes focus, which is what a
   *  one-shot value (a link, a token) wants: focus it and copy it. */
  selectOnFocus?: boolean;
  /** Puts the caret there, for a caller that writes into the value itself.
   *  Left out, the entry keeps its own. */
  selection?: TextSelection;
  onSelectionChange?: (next: TextSelection) => void;
  label?: string;
  /** The control shell's size. Defaults to the app's (`KitProvider`), so a
   *  call site states this only when it differs from the rest of the app. */
  size?: ControlSize;
  textStyle?: StyleProp<TextStyle>;
  /** The shell belongs to something else - the well of an <InputGroup>, the row
   *  of a command palette. See `fieldShell` for what that drops and why. */
  flat?: boolean;
}

interface TextFieldProps
  extends Omit<BoxProps, 'children' | 'ring' | keyof FieldProps>, FieldProps {}

const FIELD_PROPS = {
  value: true,
  defaultValue: true,
  onValueChange: true,
  type: true,
  onSubmit: true,
  onFocus: true,
  onBlur: true,
  entryRef: true,
  placeholder: true,
  icon: true,
  trailing: true,
  physicalKeyboard: true,
  autoFocus: true,
  keyboardType: true,
  autoComplete: true,
  invalid: true,
  readOnly: true,
  selectOnFocus: true,
  selection: true,
  onSelectionChange: true,
  label: true,
  size: true,
  textStyle: true,
  flat: true,
} satisfies PropNames<keyof FieldProps>;

/** The props the field does not read, for the box around the entry. */
export const boxOf = (props: Readonly<TextFieldProps>) => without(props, FIELD_PROPS);

export type { TextFieldProps, TextFieldType, TextSelection };
