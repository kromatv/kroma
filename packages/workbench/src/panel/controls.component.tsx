// Built from the kit, so the panel works with a remote.

import { ARROW, Box, Chip, Divider, Field, HAND, Switch, style, Text } from '@kromatv/ui/kit';
import { memo } from 'react';
import type { Control, ResolvedControl } from '../story/derive';

const MAX_CHIPS = 8;

interface ControlRowProps {
  name: string;
  control: Control;
  value: unknown;
  onChange: (name: string, next: unknown) => void;
}

function Stepper({
  label,
  onPrev,
  onNext,
}: Readonly<{ label: string; onPrev: () => void; onNext: () => void }>) {
  return (
    <Box row align="center" gap={8} style={HAND}>
      <Chip variant="surface" icon="chevron-left" onPress={onPrev} />
      <Box minW={120} align="center" style={ARROW}>
        <Text variant="meta" lines={1}>
          {label}
        </Text>
      </Box>
      <Chip variant="surface" icon="chevron-right" onPress={onNext} />
    </Box>
  );
}

function SelectControl({
  options,
  value,
  onChange,
}: Readonly<{ options: string[]; value: unknown; onChange: (next: string) => void }>) {
  const current = typeof value === 'string' ? value : '';
  if (options.length <= MAX_CHIPS) {
    return (
      <Box row wrap gap={8} style={HAND}>
        {options.map((option) => (
          <Chip
            key={option}
            variant="subtle"
            label={option || 'none'}
            active={option === current}
            onPress={() => onChange(option)}
          />
        ))}
      </Box>
    );
  }
  const at = Math.max(0, options.indexOf(current));
  const step = (delta: number) =>
    onChange(options[(at + delta + options.length) % options.length] as string);
  return <Stepper label={current || 'none'} onPrev={() => step(-1)} onNext={() => step(1)} />;
}

function NumberControl({
  control,
  value,
  onChange,
}: Readonly<{
  control: Extract<Control, { kind: 'number' }>;
  value: unknown;
  onChange: (next: number) => void;
}>) {
  const current = typeof value === 'number' ? value : control.min;
  const step = (delta: number) => {
    const next = Math.min(control.max, Math.max(control.min, current + delta * control.step));
    // 0.1 + 0.2 must not read 0.30000000000000004.
    onChange(Number(next.toFixed(4)));
  };
  return <Stepper label={String(current)} onPrev={() => step(-1)} onNext={() => step(1)} />;
}

// The args change on every keystroke, and each row would render again.
const ControlRow = memo(function ControlRow({
  name,
  control,
  value,
  onChange,
}: Readonly<ControlRowProps>) {
  const set = (next: unknown) => onChange(name, next);
  if (control.kind === 'boolean') {
    return (
      <Box row align="center" justify="space-between" gap={12}>
        <Text variant="meta" color="textDim">
          {name}
        </Text>
        <Switch checked={value === true} onCheckedChange={set} label={name} />
      </Box>
    );
  }
  return (
    <Box gap={8}>
      <Text variant="meta" color="textDim">
        {name}
      </Text>
      {control.kind === 'text' ? (
        // The row draws the name, so here it is only the accessible one.
        <Field.Root label={name} hideLabel>
          <Field.Input
            value={typeof value === 'string' ? value : ''}
            onValueChange={set}
            physicalKeyboard
            // Or opening a story would scroll the panel to its first text prop and type into it.
            autoFocus={false}
            py={10}
            radius="md"
            bg="surface2"
            textStyle={textInput}
          />
        </Field.Root>
      ) : null}
      {control.kind === 'select' ? (
        <SelectControl options={control.options} value={value} onChange={set} />
      ) : null}
      {control.kind === 'number' ? (
        <NumberControl control={control} value={value} onChange={set} />
      ) : null}
    </Box>
  );
});

interface ControlsProps {
  controls: readonly ResolvedControl[];
  args: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  // Absent where there is nothing to put back.
  onReset?: () => void;
}

/** The panel. Variants lead, because they are the design's own axes; the plain
 * props that follow are the content you pour into them. */
function Controls({ controls, args, onChange, onReset }: Readonly<ControlsProps>) {
  const variants = controls.filter((control) => control.variant);
  const props = controls.filter((control) => !control.variant);
  if (controls.length === 0) {
    return (
      <Text variant="meta" color="textDim">
        This component exposes nothing to adjust.
      </Text>
    );
  }
  const sections = [
    { title: 'Variants', rows: variants },
    { title: 'Props', rows: props },
  ].filter((section) => section.rows.length > 0);
  return (
    <Box gap={24}>
      {sections.map((section, at) => (
        <Box key={section.title} gap={24}>
          {at > 0 ? <Divider spacing={0} /> : null}
          <Box gap={16}>
            <Box row align="center" between gap={12}>
              <Text variant="overline" color="accent">
                {section.title}
              </Text>
              {at === 0 && onReset ? (
                <Chip variant="surface" icon="repeat" label="Reset" onPress={onReset} />
              ) : null}
            </Box>
            {section.rows.map((control) => (
              <ControlRow
                key={control.key}
                name={control.key}
                control={control.control}
                value={args[control.key]}
                onChange={onChange}
              />
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

const textInput = style({ fontSize: 15, fontWeight: '600' });

export { Controls };
