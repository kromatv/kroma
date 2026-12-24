import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { Text, type TextProps } from '#ui/components/atoms/text';
import { ListEdge } from '#ui/components/molecules/list-row/list-group.component';
import { sortParts } from '#ui/lib/parts/parts';

interface SectionRootProps extends Omit<BoxProps, 'children'> {
  /** Space between the band's content rows, not between them and the header.
   *  Defaults to 16. */
  gap?: number;
  /** A `<Section.Header>` must be a DIRECT child to sit over the content, and a
   *  `<Section.Footer>` one to sit under it; every other child is content. */
  children?: ReactNode;
}

const ListInset = createContext<number | undefined>(undefined);

function useListEdge() {
  const [edges, setEdges] = useState<readonly number[]>([]);
  const report = useCallback((edge: number | null) => {
    setEdges((held) => (edge === null ? held.slice(1) : [...held, edge]));
  }, []);
  return { inset: edges[0], report };
}

function Root({ gap = 16, children, ...box }: Readonly<SectionRootProps>) {
  const [header, footer, body] = sortParts(children, Header, Footer);
  const { inset, report } = useListEdge();
  const content = (
    <Box gap={gap} pt={4}>
      {body}
    </Box>
  );
  return (
    <ListEdge value={report}>
      <ListInset value={inset}>
        <Box gap={12} {...box}>
          {header}
          {footer.length > 0 ? (
            <Box gap={8}>
              {content}
              <Text variant="meta" color="textDim" px={inset}>
                {footer}
              </Text>
            </Box>
          ) : (
            content
          )}
        </Box>
      </ListInset>
    </ListEdge>
  );
}

const TITLE_ROOM = 120;

/** The band's opening row. Over a band of rows it lines up with the rows'
 *  text rather than with the edge of their card. A `<Section.Title>` must be a
 *  DIRECT child to take what the line leaves, so that actions that fit beside
 *  it sit at the far end. */
function Header({ children }: Readonly<{ children: ReactNode }>) {
  const inset = useContext(ListInset);
  const [title, rest] = sortParts(children, Title);
  return (
    <Box row wrap align="center" gap={12} px={inset}>
      {title.length > 0 ? (
        <Box grow={1} shrink={1} basis={0} minW={TITLE_ROOM}>
          {title}
        </Box>
      ) : null}
      {rest}
    </Box>
  );
}

// A band sits under whatever titles the screen it is on, so it is a level-2
// heading. `aria-level` is react-native-web's prop: React Native's types stop
// at what its own platforms read, and a header given no level renders as an
// <h1>, which is the screen's.
const BAND_HEADING = { accessibilityRole: 'header', 'aria-level': 2 } as TextProps;

/** The overline naming the band, and the band's heading to assistive tech. */
function Title({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Text {...BAND_HEADING} variant="overline" color="textDim">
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
 * content. Over a `<ListRow.Group>`, the title and the note line up with what
 * its rows lead with, their text or their icon.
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
