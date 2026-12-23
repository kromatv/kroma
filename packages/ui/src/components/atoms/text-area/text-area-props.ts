import type { StyleProp, TextStyle } from 'react-native';
import type { BoxProps } from '#ui/components/atoms/box';
import type { ChangeDetails } from '#ui/lib/control';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { type PropNames, without } from '#ui/lib/parts/without';

interface AreaProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (next: string, details: ChangeDetails) => void;
  /** After the entry takes focus; see <TextField>. */
  onFocus?: () => void;
  /** After the entry loses focus: the commit point of a save-on-blur field. */
  onBlur?: () => void;
  placeholder?: string;
  rows?: number;
  maxRows?: number;
  autoSize?: boolean;
  physicalKeyboard?: boolean;
  autoFocus?: boolean;
  invalid?: boolean;
  label?: string;
  /** The control shell's size; see <TextField>. */
  size?: ControlSize;
  /** A caller setting a bigger font here should set `lineHeight` with it: that
   *  is what `rows` counts. */
  textStyle?: StyleProp<TextStyle>;
  /** The shell belongs to something else - the well of an <InputGroup>. See
   *  `fieldShell` for what that drops and why. */
  flat?: boolean;
}

export interface TextAreaProps
  extends Omit<BoxProps, 'children' | 'ring' | keyof AreaProps>, AreaProps {}

const AREA_PROPS = {
  value: true,
  defaultValue: true,
  onValueChange: true,
  onFocus: true,
  onBlur: true,
  placeholder: true,
  rows: true,
  maxRows: true,
  autoSize: true,
  physicalKeyboard: true,
  autoFocus: true,
  invalid: true,
  label: true,
  size: true,
  textStyle: true,
  flat: true,
} satisfies PropNames<keyof AreaProps>;

/** The props the area does not read, for the box around the entry. */
export const boxOf = (props: Readonly<TextAreaProps>) => without(props, AREA_PROPS);
