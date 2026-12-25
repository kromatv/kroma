import { type StyleDecl, svFor } from '@kromatv/ui/kit';
import { Focusable } from '@kromatv/ui/kit/atoms/focusable';
import { Icon, type IconName } from '@kromatv/ui/kit/atoms/icon';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { Tooltip } from '@kromatv/ui/kit/molecules/tooltip';
import type { VariableState } from '#site/lib/placeables';

type TokenTone = 'placeholder' | 'ref' | VariableState;

const token = svFor<{ root: StyleDecl; label: StyleDecl; glyph: { color: string } }>()({
  slots: {
    root: { row: true, align: 'center', gap: 3, px: 5, mx: 1, radius: 5, borderWidth: 1 },
    label: { fontSize: 13, lineHeight: 18 },
    glyph: { color: 'text' },
  },
  variants: {
    tone: {
      placeholder: {
        root: { bg: 'accentSoft', border: 'accent/35', ':hover': { bg: 'accentSoftHover' } },
        label: { color: 'accentText' },
      },
      ref: {
        root: { bg: 'info/12', border: 'info/35', ':hover': { bg: 'info/22' } },
        label: { color: 'info' },
      },
      present: {
        root: { bg: 'success/12', border: 'success/35' },
        label: { color: 'success' },
        glyph: { color: 'success' },
      },
      missing: {
        root: { bg: 'accentSoft', border: 'accent/50', ':hover': { bg: 'accentSoftHover' } },
        label: { color: 'accentText' },
        glyph: { color: 'accentText' },
      },
      optional: {
        root: { bg: 'tint/6', border: 'border' },
        label: { color: 'textMuted' },
        glyph: { color: 'textMuted' },
      },
      unknown: {
        root: { bg: 'danger/12', border: 'danger/40' },
        label: { color: 'danger' },
        glyph: { color: 'danger' },
      },
    },
  },
  defaults: { tone: 'placeholder' },
});

const GLYPH: Partial<Record<TokenTone, IconName>> = {
  present: 'check',
  missing: 'plus',
  unknown: 'alert-circle',
};

/** One placeholder or reference as a chip in its `tone`, `hint` told over it; with `onInsert`, a button that inserts it. */
export function Placeable({
  value,
  tone,
  hint,
  onInsert,
}: Readonly<{ value: string; tone: TokenTone; hint: string; onInsert?: () => void }>) {
  const glyph = GLYPH[tone];
  return (
    <Tooltip label={hint}>
      <Focusable
        sv={token}
        vars={{ tone }}
        label={onInsert ? `Insert ${value}` : value}
        role={onInsert ? 'button' : 'none'}
        tabbable={onInsert !== undefined}
        onPress={onInsert}
        focusScale={1}
      >
        {({ slots }) => (
          <>
            {glyph ? <Icon name={glyph} size={12} color={slots.glyph.color} /> : null}
            <Text font="mono" style={slots.label}>
              {value}
            </Text>
          </>
        )}
      </Focusable>
    </Tooltip>
  );
}
