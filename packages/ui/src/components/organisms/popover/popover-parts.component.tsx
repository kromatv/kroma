import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { usePopover } from './popover-context';

/** The popup's heading block: a <Popover.Title> and the <Popover.Subtitle>
 *  under it, held closer together than the rest of the popup. */
function Header({ children }: Readonly<{ children: ReactNode }>) {
  return <Box gap={6}>{children}</Box>;
}

function Line({ part, ...props }: Readonly<{ part: 'Title' | 'Subtitle'; children: ReactNode }>) {
  const { titleId, subtitleId } = usePopover(part);
  if (part === 'Title') {
    return <Text nativeID={titleId} variant="label" accessibilityRole="header" {...props} />;
  }
  return <Text nativeID={subtitleId} variant="meta" color="textMuted" {...props} />;
}

/** Names the popup. It is the name a reader hears, unless the Root's `label`
 *  gives one. */
function Title(props: Readonly<{ children: ReactNode }>) {
  return <Line part="Title" {...props} />;
}

/** The line under the title, read as the popup's description. */
function Subtitle(props: Readonly<{ children: ReactNode }>) {
  return <Line part="Subtitle" {...props} />;
}

export { Header, Subtitle, Title };
