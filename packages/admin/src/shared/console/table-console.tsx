import { useT } from '@kromatv/ui';
import {
  Box,
  type ColorValue,
  Field,
  IconButton,
  Chip as KitChip,
  styles,
  Text,
  toast,
  useStyles,
} from '@kromatv/ui/kit';
import { useCallback, useRef } from 'react';

const RELOAD_WINDOW_MS = 1500;

/** Coalesce event-driven reloads to at most one call per 1.5 s. */
export function useThrottledReload(reload: () => unknown): () => void {
  const lastReloadRef = useRef(0);
  return useCallback(() => {
    const now = Date.now();
    if (now - lastReloadRef.current < RELOAD_WINDOW_MS) {
      return;
    }
    lastReloadRef.current = now;
    void reload();
  }, [reload]);
}

/** Says what a console action did, in the shell's toaster. */
export function flash(message: string): void {
  toast({ message });
}

function Clear({ onClear }: Readonly<{ onClear: () => void }>) {
  const t = useT();
  return (
    <IconButton
      variant="ghost"
      diameter={28}
      glyph={16}
      icon="x"
      label={t('common.clear')}
      onPress={onClear}
    />
  );
}

/** The header search box with a clear button, as wide as its line on a phone. */
export function ConsoleSearch({
  value,
  onChange,
  placeholder,
}: Readonly<{ value: string; onChange: (v: string) => void; placeholder: string }>) {
  return (
    <Box w={{ base: '100%', md: 320 }} maxW="100%">
      <Field.Root label={placeholder} hideLabel>
        <Field.Input
          type="search"
          icon="search"
          placeholder={placeholder}
          value={value}
          onValueChange={onChange}
          trailing={value ? <Clear onClear={() => onChange('')} /> : null}
        />
      </Field.Root>
    </Box>
  );
}

/** The "N tracked · M need action" summary line above the table. */
export function ConsoleSummary({
  total,
  totalLabel,
  accent,
  accentLabel,
}: Readonly<{ total: number; totalLabel: string; accent: number; accentLabel: string }>) {
  return (
    <Text variant="label" color="textDim" mt={6} mb={20}>
      <Text variant="label">{total.toLocaleString()}</Text> {totalLabel} ·{' '}
      <Text variant="label" color="accentText">
        {accent.toLocaleString()}
      </Text>{' '}
      {accentLabel}
    </Text>
  );
}

const sDefinition = styles({ blueActive: { bg: 'info' } });

/** A filter chip on the kit pill. `tone` picks the active fill (defaults to the
 * amber accent; `blue` keeps the console's type-filter family). */
export function Chip({
  label,
  count,
  dot,
  on,
  tone = 'accent',
  onClick,
}: Readonly<{
  label: string;
  count?: number;
  dot?: ColorValue;
  on: boolean;
  tone?: 'accent' | 'blue';
  onClick: () => void;
}>) {
  const s = useStyles(sDefinition);

  return (
    <KitChip
      active={on}
      label={label}
      dot={dot}
      count={count}
      onPress={onClick}
      style={on && tone === 'blue' ? s.blueActive : null}
    />
  );
}
