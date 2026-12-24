import { Button, type ButtonProps } from '#ui/components/atoms/button';
import type { IconName } from '#ui/components/atoms/icon';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Spinner } from '#ui/components/atoms/spinner';
import { useBreakpoint } from '#ui/core';
import { useInPageBar } from './page-bar.hook';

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

type Drawn = PageHeaderActionProps & Required<Pick<PageHeaderActionProps, 'variant'>>;

function InPage({ icon, label, variant, loading, onPress, ...rest }: Readonly<Drawn>) {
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

/** One thing the page does. A button with its words where there is room, and
 *  its glyph alone on a phone, where it keeps its name for a screen reader.
 *  Under a shell's bar that holds the title it stands in that bar. */
function Action({ variant = 'primary', ...action }: Readonly<PageHeaderActionProps>) {
  const { icon, label, disabled, loading, onPress } = action;
  const held = useInPageBar({ icon, label, disabled, loading, onPress });
  return held ? null : <InPage variant={variant} {...action} />;
}

export type { PageHeaderActionProps };
export { Action };
