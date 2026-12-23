import { type ReactNode, useId, useMemo } from 'react';
import { Text } from '#ui/components/atoms/text';
import type { Naming } from '#ui/lib/a11y/naming-props';
import { sortParts } from '#ui/lib/parts/parts';
import { surfaceBands } from '#ui/lib/surface/surface-bands';
import { Footer, Header, Media, Panel, type Shell } from './dialog-parts.component';
import type { DialogRootProps } from './dialog-props';

interface Said extends Naming {
  description?: string;
  media: ReactNode[];
}

function headerOf({ title, titleId, description, descriptionId, media }: Readonly<Said>) {
  if (!title && !description && media.length === 0) {
    return null;
  }
  return (
    <Header>
      {media}
      {title ? (
        <Text nativeID={titleId} variant="h2">
          {title}
        </Text>
      ) : null}
      {description ? (
        <Text nativeID={descriptionId} color="textMuted" variant="body">
          {description}
        </Text>
      ) : null}
    </Header>
  );
}

interface Asked extends Pick<
  DialogRootProps,
  'title' | 'titleHidden' | 'description' | 'children'
> {
  pad: number;
}

function useShell({
  pad,
  header,
  footer,
}: Readonly<{ pad: number; header: ReactNode; footer: ReactNode }>) {
  const hasHeader = Boolean(header);
  const hasFooter = Boolean(footer);
  return useMemo<Shell>(() => ({ pad, hasHeader, hasFooter }), [pad, hasHeader, hasFooter]);
}

/** The three bands of a panel, and what names it: by reference only where the
 *  Root drew the header itself, because a composed `<Dialog.Header>` holds
 *  neither id. */
export function useDialogBands({
  title,
  titleHidden,
  description,
  children,
  pad,
}: Readonly<Asked>) {
  const titleId = useId();
  const descriptionId = useId();
  const [media, rest] = sortParts(children, Media);
  const parts = { header: Header, panel: Panel, footer: Footer };
  const { panel, footer, loose, unplaced, ...own } = surfaceBands(rest, parts);
  const drawn = own.header ? {} : { title: titleHidden ? undefined : title, description };
  const header = own.header ?? headerOf({ ...drawn, titleId, descriptionId, media });
  const shell = useShell({ pad, header, footer });
  const naming = {
    title,
    titleId: drawn.title ? titleId : undefined,
    descriptionId: drawn.description ? descriptionId : undefined,
  };
  return { header, panel: panel ?? <Panel>{loose}</Panel>, footer, unplaced, naming, shell };
}
