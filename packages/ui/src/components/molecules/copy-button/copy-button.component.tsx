import { Button, type ButtonSize, type ButtonVariant } from '#ui/components/atoms/button';
import type { IconName } from '#ui/components/atoms/icon';
import { IconButton } from '#ui/components/atoms/icon-button';
import { type CopyState, useCopy } from '#ui/lib/dom/use-copy.hook';
import { useTDefault } from '#ui/services/i18n';

export interface CopyButtonProps {
  /** What lands on the clipboard. */
  value: string;
  /** Defaults to the interface's "Copy". */
  label?: string;
  /** Said once the write lands. Defaults to the interface's "Copied". */
  copiedLabel?: string;
  /** Said when the platform refuses the write: an insecure origin, or a
   *  document that does not have focus. Defaults to the interface's own. */
  failedLabel?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  /** Glyph only, for a control that repeats on every row of a page. `label`
   *  stays the accessible name. */
  iconOnly?: boolean;
}

const GLYPH_FACE = 30;
const GLYPH = 16;

// The failure is SAID rather than left looking like the press did nothing.
const GLYPH_OF: Record<CopyState, IconName> = {
  idle: 'copy',
  copied: 'check',
  failed: 'alert-triangle',
};

type Words = Pick<CopyButtonProps, 'label' | 'copiedLabel' | 'failedLabel'>;

function useSaid(state: CopyState, { label, copiedLabel, failedLabel }: Words): string {
  const t = useTDefault();
  const words: Record<CopyState, string> = {
    idle: label ?? t('common.copy'),
    copied: copiedLabel ?? t('common.copied'),
    failed: failedLabel ?? t('common.copyFailed'),
  };
  return words[state];
}

/** Copies `value` and confirms it on the control itself, rather than by toast.
 * Renders nothing where the platform has no clipboard: a television has neither
 * one nor anywhere to paste. */
export function CopyButton({
  value,
  label,
  copiedLabel,
  failedLabel,
  size = 'sm',
  variant = 'outline',
  iconOnly = false,
}: Readonly<CopyButtonProps>) {
  const { available, state, copy } = useCopy();
  // The glyph is the whole confirmation on the icon-only face, so the name has
  // to carry it too or the press reads as having done nothing.
  const said = useSaid(state, { label, copiedLabel, failedLabel });
  const onPress = () => copy(value);

  if (!available) {
    return null;
  }

  if (iconOnly) {
    return (
      <IconButton
        variant="ghost"
        diameter={GLYPH_FACE}
        glyph={GLYPH}
        icon={GLYPH_OF[state]}
        label={said}
        onPress={onPress}
      />
    );
  }

  return (
    <Button size={size} variant={variant} icon={GLYPH_OF[state]} label={said} onPress={onPress} />
  );
}
