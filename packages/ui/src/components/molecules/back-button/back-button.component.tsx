import { Button } from '#ui/components/atoms/button';
import { IconButton, type IconButtonProps } from '#ui/components/atoms/icon-button';

interface BackButtonProps extends Omit<IconButtonProps, 'icon'> {
  /** Where it goes, spelled out beside the chevron: "Modules", not "Back". A
   *  header uses it so the destination is readable; a control floating over
   *  artwork leaves it off and stays a disc. */
  text?: string;
}

// An open stroke reads small at the disc's default 40%, so the chevron gets
// exactly half the diameter.
function discSize({
  diameter = 44,
  glyph = Math.round(diameter / 2),
}: Pick<BackButtonProps, 'diameter' | 'glyph'>) {
  return { diameter, glyph };
}

const wordedVariant = (variant: BackButtonProps['variant']) =>
  variant === 'primary' || variant === 'danger' ? variant : 'ghost';

/** The shared way back: a chevron <IconButton>, scrimmed to float over artwork.
 *  `label` is the accessible name and defaults to plain English. With `text` it is a
 *  <Button> in the same variant, since an icon disc cannot hold words. */
function BackButton({
  diameter,
  glyph,
  variant = 'scrim',
  focusFill = true,
  focusScale = 1.08,
  hitSlop = 8,
  label = 'Back',
  text,
  ...rest
}: Readonly<BackButtonProps>) {
  const shared = { ...rest, icon: 'chevron-left', hitSlop } as const;
  if (text !== undefined) {
    return <Button {...shared} label={text} variant={wordedVariant(variant)} size="sm" />;
  }
  return (
    <IconButton
      {...shared}
      {...discSize({ diameter, glyph })}
      variant={variant}
      focusFill={focusFill}
      focusScale={focusScale}
      label={label}
    />
  );
}

export type { BackButtonProps };
export { BackButton };
