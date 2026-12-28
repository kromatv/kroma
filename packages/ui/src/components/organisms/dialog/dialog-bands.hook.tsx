import { type ReactNode, useId, useMemo } from 'react';
import { Text } from '#ui/components/atoms/text';
import type { Naming } from '#ui/lib/a11y/naming-props';
import { sortParts } from '#ui/lib/parts/parts';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { surfaceBands } from '#ui/lib/surface/surface-bands';
import { useWayOut } from '#ui/lib/surface/way-out';
import { Actions } from './dialog-actions.component';
import { Footer, Header, Media, Panel, type Shell } from './dialog-parts.component';
import type { DialogRootProps } from './dialog-props';

const WORDS = { title: 'h2', description: 'body' } as const;
const TEN_FOOT_WORDS = { title: 'subheadingTv', description: 'leadTv' } as const;

interface Drawn {
  title?: string;
  description?: string;
}

interface Said extends Naming, Drawn {
  media: ReactNode[];
  words: typeof WORDS | typeof TEN_FOOT_WORDS;
}

function headerOf({ title, titleId, description, descriptionId, media, words }: Readonly<Said>) {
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

function footed(own: ReactNode, actions: readonly ReactNode[]) {
  if (own || actions.length === 0) {
    return { footer: own, dropped: actions.length };
  }
  return { footer: <Footer>{actions}</Footer>, dropped: 0 };
}

type HeaderAsk = Pick<DialogRootProps, 'title' | 'titleHidden' | 'description'> & {
  media: ReactNode[];
};

/** The words of the header the Root draws, or null where it draws none. A panel
 *  nothing closes needs a header for its close button, and the title it kept
 *  hidden heads that one. */
function useDrawnWords({ title, titleHidden, description, media }: HeaderAsk): Drawn | null {
  const { missing } = useWayOut();
  const shown = titleHidden ? undefined : title;
  if (shown || description || media.length > 0) {
    return { title: shown, description };
  }
  return missing ? { title } : null;
}

function namingOf(drawn: Drawn | null, { title, titleId, descriptionId }: Naming): Naming {
  return {
    title,
    titleId: drawn?.title ? titleId : undefined,
    descriptionId: drawn?.description ? descriptionId : undefined,
  };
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
  const said = useDrawnWords({ title, titleHidden, description, media });
  const drawn = own.header ? null : said;
  const header = drawn ? headerOf({ ...drawn, titleId, descriptionId, media, words }) : own.header;
  const shell = useShell({ pad, header, footer });
  const naming = namingOf(drawn, { title, titleId, descriptionId });
  const bands = { header, panel: panel ?? <Panel>{loose}</Panel>, footer };
  return { ...bands, unplaced: unplaced + dropped, naming, shell };
}
