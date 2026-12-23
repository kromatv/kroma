// On a TV, typing goes through the on-screen keyboard, so the field renders as a
// non-focusable value plus caret - nothing may invite a click that summons the
// platform IME.

import { type ReactNode, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import type { ControlMetrics } from '#ui/lib/field/field-shell';
import { SoftValue, TypedEntry } from './text-field-entry.component';
import { useTextEntry } from './text-field-entry.hook';
import { boxOf, type TextFieldProps } from './text-field-props';
import { REVEAL_SIZE, RevealButton } from './text-field-reveal.component';
import { useFieldWell } from './text-field-well.hook';

// A side holding a glyph or an inner button insets by py, not px, so it sits as
// far from its edge as from the top and bottom.
const insets = ({ gap, px, py }: ControlMetrics, start: ReactNode, end: ReactNode) => ({
  gap,
  py,
  ps: start ? py : px,
  pe: end ? py : px,
});

// A well of the entry's own height, so the glyph never sets the row's.
const Leading = ({ icon, side }: Readonly<{ icon: IconName; side: number }>) => (
  <Box w={side} h={side} center>
    <Icon name={icon} size={20} thickness={1.8} color="text/50" />
  </Box>
);

function Reveal({
  metrics: { line, py },
  ...button
}: Readonly<{ metrics: ControlMetrics; revealed: boolean; onToggle: () => void }>) {
  return (
    <>
      {/* In the flow the button's padding would set the row's height: a spacer
          holds its place and the button is laid over it. */}
      <Box w={line} />
      <RevealButton {...button} end={py + (line - REVEAL_SIZE) / 2} />
    </>
  );
}

function TextField(props: Readonly<TextFieldProps>) {
  const { icon, trailing, placeholder, textStyle } = props;
  const [revealed, setRevealed] = useState(false);
  const { metrics, within, coat, ...well } = useFieldWell(props);
  const { value, typed, input, told } = useTextEntry(props);
  const box = boxOf(props);
  const secret = props.type === 'password';
  const masked = secret && !revealed;
  const ink = { metrics, textStyle };
  const { onFocus, onBlur } = within;
  return (
    <Box
      row
      align="center"
      {...insets(metrics, icon, secret || trailing)}
      {...well.box}
      {...box}
      // The whole field lands the caret, its padding and icon included. A drag
      // taken by the list around it never releases here.
      onStartShouldSetResponder={() => typed}
      onResponderRelease={() => input.current?.focus()}
      style={[...well.style, box.style]}
    >
      {coat}
      {icon ? <Leading icon={icon} side={metrics.line} /> : null}
      {typed ? (
        <TypedEntry {...told} {...ink} {...{ input, onFocus, onBlur }} secureTextEntry={masked} />
      ) : (
        <SoftValue {...ink} value={value} masked={masked} placeholder={placeholder} />
      )}
      {secret ? (
        <Reveal metrics={metrics} revealed={revealed} onToggle={() => setRevealed(!revealed)} />
      ) : null}
      {trailing}
    </Box>
  );
}

export type { TextFieldType } from './text-field-props';
export type { TextFieldProps };
export { TextField };
