import { type ReactNode, useMemo } from 'react';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { Popover } from '#ui/components/organisms/popover';
import { selectTriggerVariants } from '#ui/components/organisms/select';
import { type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import { useLocaleDefault, useTDefault } from '#ui/services/i18n';
import { DatePickerContext, type DatePickerState, useDatePicker } from './date-picker-context';
import {
  type DatePickerDetails,
  type DatePickerRangeValueProps,
  type DatePickerSingleValueProps,
  useDatePickerControl,
} from './date-picker-control.hook';
import { dayWriter } from './date-picker-dates';
import { Popup } from './date-picker-popup.component';

interface DatePickerRootBase {
  /** Names the field to assistive tech; the trigger announces it with the date
   *  picked. Falls back to `placeholder`. */
  label?: string;
  /** What the trigger reads before a date is picked. Defaults to "Pick a date"
   *  in the reader's language. */
  placeholder?: string;
  open?: boolean;
  defaultOpen?: boolean;
  /** `details.reason` says what opened or closed it: `pick` or `span` for the
   *  press on the calendar that closed it. */
  onOpenChange?: (open: boolean, details: DatePickerDetails) => void;
  /** Where the calendar appears: `auto` (the default) asks the shell, and then
   *  the platform - a dialog under a D-pad, a panel beside the trigger under a
   *  pointer. Naming one overrides both. */
  presentation?: SurfacePresentation;
  disabled?: boolean;
  /** A <DatePicker.Trigger> and a <DatePicker.Popup>, anywhere under the Root. */
  children: ReactNode;
}

type DatePickerSingleRootProps = DatePickerRootBase & DatePickerSingleValueProps;
type DatePickerRangeRootProps = DatePickerRootBase & DatePickerRangeValueProps;
type DatePickerRootProps = DatePickerSingleRootProps | DatePickerRangeRootProps;

function useWritten(value: readonly string[]): string | undefined {
  const t = useTDefault();
  const locale = useLocaleDefault();
  const write = useMemo(() => dayWriter(locale, t), [locale, t]);
  return write(value);
}

function Root(props: Readonly<DatePickerRootProps>) {
  const { label, presentation = 'auto', disabled = false, children } = props;
  const t = useTDefault();
  const { value, pick, span, open, setOpen } = useDatePickerControl(props);
  const written = useWritten(value);
  const placeholder = props.placeholder ?? t('datePicker.placeholder');
  const range = props.range === true;
  const state = useMemo<DatePickerState>(
    () => ({ value, pick, span, range, disabled, label, written, placeholder }),
    [value, pick, span, range, disabled, label, written, placeholder],
  );
  return (
    <DatePickerContext value={state}>
      <Popover.Root
        label={label ?? placeholder}
        open={open}
        onOpenChange={setOpen}
        presentation={presentation}
      >
        {children}
      </Popover.Root>
    </DatePickerContext>
  );
}

interface DatePickerTriggerProps extends Omit<
  FocusableProps,
  | 'children'
  | 'sv'
  | 'vars'
  | 'role'
  | 'label'
  | 'expanded'
  | 'disabled'
  | 'onPress'
  | 'style'
  | 'asChild'
> {
  /** The control shell's size; see <TextField>. */
  size?: ControlSize;
  invalid?: boolean;
  /** Stretch to the width of the parent. */
  block?: boolean;
  /** A glyph before the date. */
  icon?: IconName;
  /** Hands the trigger's press, its anchor and its open state to the one
   *  element in `children`, a control of your own, instead of drawing the field. */
  asChild?: boolean;
  style?: StyleProp<ViewStyle>;
  /** The control of your own, under `asChild`. */
  children?: ReactNode;
}

function nameOf(state: DatePickerState): string {
  if (state.written === undefined) {
    return state.label ?? state.placeholder;
  }
  return state.label ? `${state.label}: ${state.written}` : state.written;
}

interface FieldFaceProps {
  icon: IconName | undefined;
  ink: StyleProp<TextStyle>;
  text: string;
}

function FieldFace({ icon, ink, text }: Readonly<FieldFaceProps>) {
  return (
    <>
      {icon ? <Icon name={icon} size={18} color="textDim" /> : null}
      <Text variant="body" lines={1} style={ink}>
        {text}
      </Text>
      <Box flex />
      <Icon name="chevron-down" size={16} color="textDim" />
    </>
  );
}

function Field({
  size,
  invalid = false,
  block = false,
  icon,
  style,
  ...focusProps
}: Readonly<Omit<DatePickerTriggerProps, 'asChild' | 'children'>>) {
  const entry = useEntryDefaults();
  const picker = useDatePicker('Trigger');
  return (
    <Popover.Trigger asChild>
      <Focusable
        {...focusProps}
        label={nameOf(picker)}
        disabled={picker.disabled}
        sv={selectTriggerVariants}
        vars={{ size: size ?? entry.size, invalid, filled: picker.written !== undefined, block }}
        style={style}
      >
        {({ slots }) => (
          <FieldFace icon={icon} ink={slots.ink} text={picker.written ?? picker.placeholder} />
        )}
      </Focusable>
    </Popover.Trigger>
  );
}

/** What opens the calendar: a field showing the date picked, or the
 *  placeholder, unless `asChild` hands the part to a control of your own. */
function Trigger({ asChild = false, children, ...field }: Readonly<DatePickerTriggerProps>) {
  if (asChild) {
    return <Popover.Trigger asChild>{children}</Popover.Trigger>;
  }
  return <Field {...field} />;
}

/**
 * One date picked from a calendar that opens off a field, or a span of them
 * under `range`. The field writes the pick in the reader's language, and a
 * press on a day closes the calendar.
 *
 * ```tsx
 * <DatePicker.Root label="Date" value={date} onValueChange={setDate}>
 *   <DatePicker.Trigger />
 *   <DatePicker.Popup />
 * </DatePicker.Root>
 * ```
 */
const DatePicker = { Root, Trigger, Popup };

export type { DatePickerDetails, DatePickerReason } from './date-picker-control.hook';
export type { DatePickerPopupProps } from './date-picker-popup.component';
export type {
  DatePickerRangeRootProps,
  DatePickerRootProps,
  DatePickerSingleRootProps,
  DatePickerTriggerProps,
};
export { DatePicker };
