import {
  Key,
  type KeyboardSize,
  keyMetrics,
  keyRowWidth,
} from '#ui/components/organisms/keyboard/key.component';
import {
  type KeyboardLayout,
  LAYOUT_LETTER_ROWS,
} from '#ui/components/organisms/keyboard/keyboard-layouts';
import { usePhysicalTyping } from '#ui/components/organisms/keyboard/use-physical-typing.hook';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useTDefault } from '#ui/services/i18n';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

const NO_ROW: readonly string[] = [];

interface SearchKeyboardProps {
  value: string;
  onValueChange: (next: string) => void;
  onClose?: () => void;
  /** Enter, once a real keyboard has typed. */
  onSubmit?: () => void;
  /** Letter order. Defaults to the alphabetical TV grid. */
  letters?: KeyboardLayout;
  /** Whether a real keyboard is attached, so typing bypasses the keys. Never
   *  true on a TV shell; a browser workbench passes it. */
  physicalKeyboard?: boolean;
  /** The key scale: `sm` for arm's length, `tv` for across a room. */
  size?: KeyboardSize;
}

/** The caller owns the text value; each key mutates it through
 * `onValueChange`, and space / delete / close call the matching handler. */
function SearchKeyboard({
  value,
  onValueChange,
  onClose,
  onSubmit,
  letters = 'abc',
  physicalKeyboard = false,
  size = 'sm',
}: Readonly<SearchKeyboardProps>) {
  usePhysicalTyping({ value, onValueChange, onSubmit, physicalKeyboard });

  // A keyboard must not require an <I18nProvider>.
  const t = useTDefault();
  const m = keyMetrics(size);
  const s = {
    grid: { gap: m.gap, width: keyRowWidth(size), alignSelf: 'center' },
    row: { flexDirection: 'row', gap: m.gap, justifyContent: 'center' },
    key: { height: m.height, width: m.width, flexShrink: 0 },
    keyText: { fontSize: m.fontSize },
  } as const;
  const letterRows = LAYOUT_LETTER_ROWS[letters];
  const lastRow = letterRows.at(-1) ?? NO_ROW;
  // Its identity never moves, or every key would be rebuilt on a keystroke.
  const type = useStableCallback((k: string) => onValueChange(value + k.toLowerCase()));
  const space = useStableCallback(() => onValueChange(`${value} `));
  const erase = useStableCallback(() => onValueChange(value.slice(0, -1)));
  const close = useStableCallback(() => onClose?.());
  return (
    <FocusColumn grid style={s.grid}>
      {/* Not a plain box: without declared rows, Up and Down step through one flat list of keys. */}
      <FocusRegion style={s.row}>
        {DIGITS.map((d) => (
          <Key key={d} size={size} label={d} onPress={type} style={s.key} textStyle={s.keyText} />
        ))}
      </FocusRegion>
      {letterRows.slice(0, -1).map((row, rowIndex) => (
        <FocusRegion key={row.join('')} style={s.row}>
          {row.map((l, at) => (
            <Key
              key={l}
              size={size}
              label={l}
              autoFocus={rowIndex === 0 && at === 0}
              onPress={type}
              style={s.key}
              textStyle={s.keyText}
            />
          ))}
        </FocusRegion>
      ))}
      <FocusRegion style={s.row}>
        {lastRow.map((l) => (
          <Key key={l} size={size} label={l} onPress={type} style={s.key} textStyle={s.keyText} />
        ))}
        <Key
          size={size}
          icon="space"
          iconSize={m.glyph}
          label={t('common.space')}
          onPress={space}
          style={s.key}
        />
        <Key
          size={size}
          icon="backspace"
          iconSize={m.glyph - 2}
          label={t('common.delete')}
          onPress={erase}
          style={s.key}
        />
        <Key
          size={size}
          icon="x"
          iconSize={m.glyph - 4}
          label={t('common.close')}
          onPress={close}
          style={s.key}
        />
      </FocusRegion>
    </FocusColumn>
  );
}

export type { SearchKeyboardProps };
export { SearchKeyboard };
