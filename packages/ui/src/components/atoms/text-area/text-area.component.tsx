// <TextArea>: the multi-line entry. A real TextInput where there is a physical
// keyboard, a non-focusable display plus caret on a television.

import { useRef } from 'react';
import type { TextInput } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { useStyleScope } from '#ui/core';
import { a11yState } from '#ui/lib/a11y/a11y';
import { defineControl, useControl } from '#ui/lib/control';
import { fieldShell, useControlMetrics, useEntryDefaults } from '#ui/lib/field/field-shell';
import { useFocusWithin } from '#ui/lib/focus/focus-within.hook';
import { SoftArea, TypedArea } from './text-area-entry.component';
import { boxOf, type TextAreaProps } from './text-area-props';

const textAreaControl = defineControl('text-area', { state: { value: '' } });

function useAreaWell(props: Readonly<TextAreaProps>) {
  const { flat = false, invalid = false } = props;
  const { focused, ...within } = useFocusWithin(props.onFocus, props.onBlur);
  const metrics = useControlMetrics(props.size);
  const shell = fieldShell(metrics, { flat, focused, invalid }, useStyleScope());
  return { metrics, within, ...shell };
}

function useAreaValue({ value, defaultValue, onValueChange }: Readonly<TextAreaProps>) {
  const [area] = useControl(textAreaControl, { value, defaultValue, onValueChange });
  return area;
}

function TextArea(props: Readonly<TextAreaProps>) {
  const defaults = useEntryDefaults();
  const { placeholder, rows, maxRows, textStyle, autoSize, autoFocus } = props;
  const { physicalKeyboard: typed = defaults.physicalKeyboard } = props;
  const input = useRef<TextInput>(null);
  const { metrics, within, ...well } = useAreaWell(props);
  const { value, setValue } = useAreaValue(props);
  const box = boxOf(props);
  const written = { value, placeholder, rows, maxRows, textStyle };
  return (
    <Box
      // Top, not centre: a field that grows downwards keeps its first line put.
      align="flex-start"
      px={metrics.px}
      py={metrics.py}
      {...well.box}
      {...box}
      // The whole field lands the caret, padding included. A drag taken by the
      // list around it never releases here.
      onStartShouldSetResponder={() => typed}
      onResponderRelease={() => input.current?.focus()}
      style={[well.edge, box.style]}
    >
      {typed ? (
        <TypedArea
          {...written}
          {...within}
          {...{ input, autoSize, autoFocus }}
          {...a11yState({ invalid: props.invalid })}
          fontSize={metrics.fontSize}
          onChangeText={setValue}
          accessibilityLabel={props.label}
        />
      ) : (
        <SoftArea {...written} />
      )}
    </Box>
  );
}

export type { TextAreaProps };
export { TextArea };
