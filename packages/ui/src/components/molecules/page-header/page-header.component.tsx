import type { ReactNode } from 'react';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text, type TextProps } from '#ui/components/atoms/text';
import { BackButton } from '#ui/components/molecules/back-button';
import { styles, useBreakpoint } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { useNameBar, useTitleInBar } from './page-bar.hook';
import { Action } from './page-header-action.component';
import { type HeaderParts, headerParts, tag } from './page-header-parts';

interface PageHeaderRootProps extends Omit<BoxProps, 'children'> {
  /** The parts, in any order. Only a DIRECT child is sorted into its place;
   *  every other child joins the title column where it was written. */
  children?: ReactNode;
}

function Wide({ parts, box }: Readonly<LayoutProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box row align="center" justify="space-between" gap={24} wrap {...box}>
      <Box row align="center" gap={BACK_GAP} shrink={1} style={s.minW}>
        {parts.back}
        <Box shrink={1} style={s.minW}>
          {parts.over}
          {parts.title}
          {parts.under}
        </Box>
      </Box>
      {parts.actions}
    </Box>
  );
}

function Phone({ parts, box }: Readonly<LayoutProps>) {
  return (
    <Box {...box}>
      {parts.over}
      <Box row wrap align="center" gapX={BACK_GAP} gapY={12}>
        {parts.back}
        <Box grow={1} shrink={1} basis={0} minW={TITLE_ROOM}>
          {parts.title}
        </Box>
        {parts.actions}
      </Box>
      {parts.under}
    </Box>
  );
}

function UnderBar({ parts, box }: Readonly<LayoutProps>) {
  const { over, title, under, actions } = parts;
  if (over.length + under.length + actions.length === 0) {
    return title;
  }
  return (
    <Box row wrap align="center" gapX={BACK_GAP} gapY={12} {...box}>
      <Box grow={1} shrink={1} basis={0} minW={TITLE_ROOM}>
        {over}
        {title}
        {under}
      </Box>
      {actions}
    </Box>
  );
}

interface LayoutProps {
  parts: HeaderParts;
  box: Omit<BoxProps, 'children'>;
}

function Root({ children, ...box }: Readonly<PageHeaderRootProps>) {
  const Titled = useBreakpoint() === 'base' ? Phone : Wide;
  const Layout = useTitleInBar() ? UnderBar : Titled;
  return <Layout parts={headerParts(children)} box={box} />;
}

interface PageHeaderTitleProps extends Pick<TextProps, 'lines'> {
  /** A quiet tail after the title: a count, a category. */
  suffix?: string;
  /** A glyph before the title, drawn in the accent at heading scale. */
  icon?: IconName;
  children: ReactNode;
}

function Heading({ suffix, icon, lines, children }: Readonly<PageHeaderTitleProps>) {
  const s = useStyles(sDefinition);
  const heading = (
    <Text variant="h1" lines={lines} accessibilityRole="header">
      {children}
      {suffix ? (
        <Text variant="h1" color="text/40" style={s.quiet}>
          {' '}
          {suffix}
        </Text>
      ) : null}
    </Text>
  );
  if (!icon) {
    return heading;
  }
  return (
    <Box row align="center" gap={GLYPH_GAP}>
      <Icon name={icon} size={GLYPH_SIZE} thickness={2} color="accent" />
      <Box shrink={1} style={s.minW}>
        {heading}
      </Box>
    </Box>
  );
}

/** The page's heading. It carries the header role, so a screen reader lands
 *  on it and the glyph beside it is not announced. Under a shell's bar that
 *  holds the title, its words stand there and nothing is drawn here. */
function Title(props: Readonly<PageHeaderTitleProps>) {
  useNameBar(props.children);
  return useTitleInBar() ? null : <Heading {...props} />;
}

/** The line under the title: what the page holds, in one sentence. */
function Subtitle({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);

  return (
    <Text variant="body" color="textDim" style={s.subtitle}>
      {children}
    </Text>
  );
}

interface PageHeaderBackProps {
  /** Where it goes, named: "Modules", not "Back". A reader should know the
   *  destination before pressing. */
  label: string;
  onPress?: () => void;
  /** Render onto the one element the children name, so the way back is a real
   *  link. See `asChild` on <Focusable>. */
  asChild?: boolean;
  children?: ReactNode;
}

/** The way out, beside the heading. Reading order is where a reader looks to
 *  leave, so it sits before the title rather than among the page's actions at
 *  the far end. */
function Back({ label, onPress, asChild, children }: Readonly<PageHeaderBackProps>) {
  return (
    <BackButton diameter={36} label={label} onPress={onPress} asChild={asChild}>
      {children}
    </BackButton>
  );
}

/** The page-level controls, at the far end of the title's line. Where a phone
 *  has no room for them there they start a line of their own under it. */
function Actions({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);

  return (
    <Box row wrap shrink={1} align="center" gap={12} ms={PUSH} style={s.minW}>
      {children}
    </Box>
  );
}

const sDefinition = styles({
  minW: { minWidth: 0 },
  quiet: { fontWeight: '400' },
  subtitle: { mt: 6 },
});
const PUSH = { base: 0, md: 'auto' } as const;
const TITLE_ROOM = 220;
const BACK_GAP = 14;
const GLYPH_GAP = 10;
const GLYPH_SIZE = 26;

/**
 * A page's opening line: the heading, a line under it, and the page-level
 * actions pinned to the other end.
 *
 * ```tsx
 * <PageHeader.Root>
 *   <PageHeader.Title>Bibliotheques</PageHeader.Title>
 *   <PageHeader.Subtitle>3 dossiers surveilles</PageHeader.Subtitle>
 * </PageHeader.Root>
 *
 * <PageHeader.Root>
 *   <PageHeader.Back label="Modules" onPress={toList} />
 *   <PageHeader.Title icon="flame">Tendances</PageHeader.Title>
 *   <PageHeader.Actions>
 *     <PageHeader.Action icon="plus" label="Ajouter" onPress={add} />
 *   </PageHeader.Actions>
 * </PageHeader.Root>
 * ```
 */
const PageHeader = {
  Root,
  Back: tag(Back, 'back'),
  Title: tag(Title, 'title'),
  Subtitle,
  Actions: tag(Actions, 'actions'),
  Action,
};

export type { PageHeaderActionProps } from './page-header-action.component';
export type { PageHeaderBackProps, PageHeaderRootProps, PageHeaderTitleProps };
export { type PageBar, PageBarContext, type PageBarEntry, type PageBarItem } from './page-bar';
export { useInPageBar, useTitleInBar } from './page-bar.hook';
export { PageHeader };
