import { type ReactNode, useId, useMemo } from 'react';
import { Text } from '#ui/components/atoms/text';
import type { Naming } from '#ui/lib/a11y/naming-props';
import { sortParts } from '#ui/lib/parts/parts';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { surfaceBands } from '#ui/lib/surface/surface-bands';
import { Actions } from './dialog-actions.component';
import { Footer, Header, Media, Panel, type Shell } from './dialog-parts.component';
import type { DialogRootProps } from './dialog-props';

const WORDS = { title: 'h2', description: 'body' } as const;
const TEN_FOOT_WORDS = { title: 'subheadingTv', description: 'leadTv' } as const;

interface Said extends Naming {
  description?: string;
  media: ReactNode[];
  words: typeof WORDS | typeof TEN_FOOT_WORDS;
}

function headerOf({ title, titleId, description, descriptionId, media, words }: Readonly<Said>) {
  if (!title && !description && media.length === 0) {
    return null;
  }
  return (
    <Header>
      {media}
      {title ? (
        <Text nativeID={titleId} variant={words.title}>
          {title}
        </Text>
      ) : null}
      {description ? (
        <Text nativeID={descriptionId} color="textMuted" variant={words.description}>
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

/** The footer the caller wrote, or one around its `<Dialog.Actions>`. Actions
 *  beside a footer of the caller's own are not drawn, and count as unplaced. */
function footed(own: ReactNode, actions: readonly ReactNode[]) {
  if (own || actions.length === 0) {
    return { footer: own, dropped: actions.length };
  }
  return { footer: <Footer>{actions}</Footer>, dropped: 0 };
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
  const words = useEntryDefaults().size === 'tv' ? TEN_FOOT_WORDS : WORDS;
  const [media, actions, rest] = sortParts(children, Media, Actions);
  const parts = { header: Header, panel: Panel, footer: Footer };
  const { panel, loose, unplaced, ...own } = surfaceBands(rest, parts);
  const { footer, dropped } = footed(own.footer, actions);
  const drawn = own.header ? {} : { title: titleHidden ? undefined : title, description };
  const header = own.header ?? headerOf({ ...drawn, titleId, descriptionId, media, words });
  const shell = useShell({ pad, header, footer });
  const naming = {
    title,
    titleId: drawn.title ? titleId : undefined,
    descriptionId: drawn.description ? descriptionId : undefined,
  };
  const bands = { header, panel: panel ?? <Panel>{loose}</Panel>, footer };
  return { ...bands, unplaced: unplaced + dropped, naming, shell };
}
