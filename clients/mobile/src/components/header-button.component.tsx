import { IconButton } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';

/** A button at the top of a page: a bare glyph on a 40 pt target. */
export function HeaderButton(button: Readonly<ComponentProps<typeof IconButton>>) {
  return <IconButton variant="ghost" diameter={40} glyph={22} hitSlop={10} {...button} />;
}
