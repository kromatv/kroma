import { useRef } from 'react';
import type { TextInput, TextInputProps, TextInputSelectionChangeEvent } from 'react-native';
import { a11yState } from '#ui/lib/a11y/a11y';
import { defineControl, useControl } from '#ui/lib/control';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import type { TextFieldProps, TextFieldType } from './text-field-props';

const TYPE_PROPS: Record<TextFieldType, Partial<TextInputProps>> = {
  text: {},
  email: { keyboardType: 'email-address', autoComplete: 'email', inputMode: 'email' },
  password: { autoComplete: 'current-password' },
  url: { keyboardType: 'url', inputMode: 'url' },
  search: { inputMode: 'search', returnKeyType: 'search' },
  number: { keyboardType: 'numeric', inputMode: 'numeric' },
};

const textFieldControl = defineControl('text-field', { state: { value: '' } });

function toldBy({ type = 'text', ...props }: Readonly<TextFieldProps>) {
  const byType = TYPE_PROPS[type];
  const { keyboardType = byType.keyboardType, autoComplete = byType.autoComplete } = props;
  return {
    ...byType,
    keyboardType,
    autoComplete,
    onSubmitEditing: props.onSubmit,
    readOnly: props.readOnly,
    selectTextOnFocus: props.selectOnFocus,
    selection: props.selection,
    onSelectionChange: ({ nativeEvent }: TextInputSelectionChangeEvent) =>
      props.onSelectionChange?.(nativeEvent.selection),
    placeholder: props.placeholder,
    accessibilityLabel: props.label,
    autoFocus: props.autoFocus,
    ...a11yState({ invalid: props.invalid }),
  };
}

/** What a field holds and what its entry is told. `typed` is false on a
 *  television, where the on-screen keyboard writes the value. */
export function useTextEntry(props: Readonly<TextFieldProps>) {
  const own = useRef<TextInput>(null);
  const defaults = useEntryDefaults();
  const { entryRef: input = own, physicalKeyboard: typed = defaults.physicalKeyboard } = props;
  const [{ value, setValue }] = useControl(textFieldControl, {
    value: props.value,
    defaultValue: props.defaultValue,
    onValueChange: props.onValueChange,
    disabled: props.readOnly,
  });
  return {
    value,
    typed,
    input,
    told: { ...toldBy(props), value, onChangeText: setValue },
  };
}
