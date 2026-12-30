import { useRef } from 'react';
import { Button } from '#ui/components/atoms/button';
import type { FocusHandle } from '#ui/components/atoms/focusable';
import {
  Key,
  type KeyboardSize,
  keyMetrics,
  keyRowWidth,
} from '#ui/components/organisms/keyboard/key.component';
import {
  DELETE_KEY,
  type KeyboardLayout,
  URL_ROWS,
} from '#ui/components/organisms/keyboard/keyboard-layouts';
import { usePhysicalTyping } from '#ui/components/organisms/keyboard/use-physical-typing.hook';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useTDefault } from '#ui/services/i18n';

interface UrlKeyboardProps {
  value: string;
  onValueChange: (next: string) => void;
  /** The submit key, and Enter once a real keyboard has typed. */
  onSubmit?: () => void;
  submitLabel?: string;
  /** Letter order. Defaults to the alphabetical TV grid. */
  letters?: KeyboardLayout;
  /** Whether a real keyboard is attached, so typing bypasses the keys. Never
   *  true on a TV shell; a browser workbench passes it. */
  physicalKeyboard?: boolean;
  /** The key scale: `sm` for arm's length, `tv` for across a room. */
  size?: KeyboardSize;
}

/** The caller owns the text value; each key mutates it through
 * `onValueChange`, and clear / submit call the matching handler. */
function UrlKeyboard({
  value,
  onValueChange,
  onSubmit,
  submitLabel,
  letters = 'abc',
  physicalKeyboard = false,
  size = 'sm',
}: Readonly<UrlKeyboardProps>) {
  const submit = useRef<FocusHandle>(null);
  const onTyped = (next: string) => {
    submit.current?.focus();
    onValueChange(next);
  };
  usePhysicalTyping({ value, onValueChange: onTyped, onSubmit, physicalKeyboard });

  const m = keyMetrics(size);
  const s = {
    column: { gap: m.gap, width: keyRowWidth(size), alignSelf: 'center' },
    key: { height: m.height, flex: 1 },
    keyText: { fontSize: m.fontSize },
    clearKey: { height: m.height, flex: 2 },
    submit: { height: m.height, flex: 3 },
    keyRow: { flexDirection: 'row', gap: m.gap },
  } as const;
  // A keyboard must not require an <I18nProvider>.
  const t = useTDefault();
  const rows = URL_ROWS[letters];
  // Its identity never moves, or every key would be rebuilt on a keystroke.
  const press = useStableCallback((k: string) => {
    if (k === DELETE_KEY) {
      onValueChange(value.slice(0, -1));
    } else {
      onValueChange(value + k);
    }
  });
  const clear = useStableCallback(() => onValueChange(''));
  return (
    <FocusColumn grid style={s.column}>
      {rows.map((row, rowIndex) => (
        <FocusRegion key={row.join('')} style={s.keyRow}>
          {row.map((k, keyIndex) => (
            <Key
              size={size}
              key={k}
              label={k === DELETE_KEY ? t('common.delete') : k}
              icon={k === DELETE_KEY ? 'backspace' : undefined}
              iconSize={m.glyph}
              autoFocus={rowIndex === 0 && keyIndex === 0}
              value={k}
              onPress={press}
              style={s.key}
              textStyle={s.keyText}
            />
          ))}
        </FocusRegion>
      ))}
      {/* In a plain box, Left and Right would do nothing between these three. */}
      <FocusRegion style={s.keyRow}>
        {/* An icon, not a character: television fonts miss U+2327 and draw an empty box. */}
        <Key
          size={size}
          label={t('common.clear')}
          icon="eraser"
          iconSize={m.glyph - 2}
          onPress={clear}
          style={s.clearKey}
        />
        <Key size={size} label="." onPress={press} style={s.key} textStyle={s.keyText} />
        {onSubmit ? (
          <Button
            variant="primary"
            focusHandle={submit}
            onPress={onSubmit}
            label={submitLabel}
            style={s.submit}
          />
        ) : null}
      </FocusRegion>
    </FocusColumn>
  );
}

export type { UrlKeyboardProps };
export { UrlKeyboard };
