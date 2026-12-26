import type { ReactNode } from 'react';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { Text, type TextProps } from '#ui/components/atoms/text';
import { sortParts } from '#ui/lib/parts/parts';

interface SectionRootProps extends Omit<BoxProps, 'children'> {
  /** Space between the band's content rows, not between them and the header.
   *  Defaults to 16. */
  gap?: number;
  /** A `<Section.Header>` must be a DIRECT child to sit over the content, and a
   *  `<Section.Footer>` one to sit under it; every other child is content. */
  children?: ReactNode;
}

function Root({ gap = 16, children, ...box }: Readonly<SectionRootProps>) {
  const [header, footer, body] = sortParts(children, Header, Footer);
  return (
    <Box gap={12} {...box}>
      {header}
      <Box gap={8}>
        <Box gap={gap} pt={4}>
          {body}
        </Box>
        {footer.length > 0 ? (
          <Text variant="meta" color="textDim">
            {footer}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}

const TITLE_ROOM = 120;

/** The band's opening row. A `<Section.Title>` must be a DIRECT child to take
 *  what the line leaves, so that actions that fit beside it sit at the far end. */
function Header({ children }: Readonly<{ children: ReactNode }>) {
  const [title, rest] = sortParts(children, Title);
  return (
    <Box row wrap align="center" gap={12}>
      {title.length > 0 ? (
        <Box grow={1} shrink={1} basis={0} minW={TITLE_ROOM}>
          {title}
        </Box>
      ) : null}
      {rest}
    </Box>
  );
}

// Level 2, because a header given no level renders as an <h1>, which is the screen's. `aria-level`
// is react-native-web's prop.
const BAND_HEADING = { accessibilityRole: 'header', 'aria-level': 2 } as TextProps;

interface SectionTitleProps {
  /** `shelf` is the larger title of a shelf in a storefront. Defaults to
   *  `band`, the overline. */
  size?: 'band' | 'shelf';
  children: ReactNode;
}

const TITLE_LOOK = {
  band: { variant: 'overline', color: 'textDim' },
  shelf: { variant: 'title', color: 'text' },
} as const satisfies Record<string, Pick<TextProps, 'variant' | 'color'>>;

/** The line naming the band, and the band's heading to assistive tech. */
function Title({ size = 'band', children }: Readonly<SectionTitleProps>) {
  return (
    <Text {...BAND_HEADING} {...TITLE_LOOK[size]}>
      {children}
    </Text>
  );
}

/** The band's controls, at the far end of the title's line. One small button,
 *  two at most: what does not fit there starts a line of its own. */
function Actions({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box row wrap align="center" gap={12} maxW="100%">
      {children}
    </Box>
  );
}

/** A note under the band's content, in a quieter ink: what a list of settings
 *  is for, said once under the card rather than over each of its rows. */
function Footer({ children }: Readonly<{ children: ReactNode }>) {
  return <>{children}</>;
}

/**
 * A titled band: an overline, the content under it, and a note under the
 * content. All three stand on the page's one edge, whether the content is a
 * list, a card or a few fields.
 *
 * ```tsx
 * <Section.Root>
 *   <Section.Header>
 *     <Section.Title>Lecture</Section.Title>
 *   </Section.Header>
 *   <PlaybackCard />
 * </Section.Root>
 *
 * <Section.Root>
 *   <Section.Header>
 *     <Section.Title>Lecture</Section.Title>
 *     <Section.Actions>
 *       <Button size="sm" label="Tout voir" onPress={seeAll} />
 *     </Section.Actions>
 *   </Section.Header>
 *   <PlaybackCard />
 * </Section.Root>
 *
 * <Section.Root>
 *   <Section.Header>
 *     <Section.Title>Lecture</Section.Title>
 *   </Section.Header>
 *   <PlaybackRows />
 *   <Section.Footer>These apply to every profile.</Section.Footer>
 * </Section.Root>
 * ```
 */
const Section = { Root, Header, Title, Actions, Footer };

export type { SectionRootProps };
export { Section };
