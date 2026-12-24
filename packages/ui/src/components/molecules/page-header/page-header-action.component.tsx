import { Button, type ButtonProps } from '#ui/components/atoms/button';
import type { IconName } from '#ui/components/atoms/icon';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Spinner } from '#ui/components/atoms/spinner';
import { useBreakpoint } from '#ui/core';

const DISC = 44;
const GLYPH = 20;
const INK = { primary: 'accentInk', glass: 'text' } as const;

interface PageHeaderActionProps extends Pick<
  ButtonProps,
  'ref' | 'onPress' | 'disabled' | 'loading'
> {
  icon: IconName;
  label: string;
  /** `primary` (the default) is the one thing the page is for; `glass` is
   *  anything beside it. */
  variant?: 'primary' | 'glass';
}

/** One thing the page does. A button with its words where there is room, and
 *  its glyph alone on a phone, where it keeps its name for a screen reader. */
function Action({
  icon,
  label,
  variant = 'primary',
  loading,
  onPress,
  ...rest
}: Readonly<PageHeaderActionProps>) {
  if (useBreakpoint() !== 'base') {
    return <Button {...{ variant, icon, label, loading, onPress }} {...rest} />;
  }
  return (
    <IconButton
      variant={variant}
      diameter={DISC}
      glyph={GLYPH}
      icon={loading ? undefined : icon}
      label={label}
      busy={loading}
      inert={loading}
      onPress={loading ? undefined : onPress}
      {...rest}
    >
      {loading ? <Spinner size={GLYPH} color={INK[variant]} /> : null}
    </IconButton>
  );
}

export type { PageHeaderActionProps };
export { Action };
