import { useT } from '@kromatv/ui';
import {
  Box,
  type ColorValue,
  Field,
  IconButton,
  Chip as KitChip,
  Text,
  toast,
  styles,
} from '@kromatv/ui/kit';
import { useCallback, useRef } from 'react';
import { useToolbarRoom } from '#admin/shared/console/toolbar-room';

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

const s = styles({ search: { w: '100%', maxW: '100%', '@md': { w: 320 } } });

/** The header search box with a clear button, as wide as its line on a phone.
 *  Where its line is a phone's it says "Search" alone, and keeps the whole of
 *  `placeholder` as its name. */
export function ConsoleSearch({
  value,
  onChange,
  placeholder,
}: Readonly<{ value: string; onChange: (v: string) => void; placeholder: string }>) {
  const t = useT();
  const tight = useToolbarRoom() === 'tight';
  return (
    <Box style={s.search}>
      <Field.Root label={placeholder} hideLabel>
        <Field.Input
          type="search"
          icon="search"
          placeholder={tight ? t('nav.search') : placeholder}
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

/** A filter chip on the kit pill, with how many it stands for. */
export function Chip({
  label,
  count,
  dot,
  on,
  onClick,
}: Readonly<{
  label: string;
  count?: number;
  dot?: ColorValue;
  on: boolean;
  onClick: () => void;
}>) {
  return <KitChip active={on} label={label} dot={dot} count={count} onPress={onClick} />;
}
