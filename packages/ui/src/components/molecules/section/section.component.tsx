import { createContext, type ReactNode, useContext, useState } from 'react';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { Divider } from '#ui/components/atoms/divider';
import { Text, type TextProps } from '#ui/components/atoms/text';
import { ListEdge, ListGroup } from '#ui/components/molecules/list-row/list-group.component';
import { partsOf, sortParts } from '#ui/lib/parts/parts';

interface SectionRootProps extends Omit<BoxProps, 'children'> {
  /** Space between the band's content rows, not between them and the header.
   *  Defaults to 16. */
  gap?: number;
  /** A `<Section.Header>` must be a DIRECT child to sit above the rule, and a
   *  `<Section.Footer>` one to sit under the content; every other child is
   *  content. */
  children?: ReactNode;
}

const ListInset = createContext<number | null>(null);

function useListEdge(body: readonly ReactNode[]) {
  const [edge, setEdge] = useState<number | null>(null);
  const listed = body.length === 1 && partsOf(body, ListGroup).length === 1;
  return listed ? { inset: edge ?? 0, report: setEdge } : { inset: null, report: null };
}

function Root({ gap = 16, children, ...box }: Readonly<SectionRootProps>) {
  const [header, footer, body] = sortParts(children, Header, Footer);
  const { inset, report } = useListEdge(body);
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
              <Text variant="meta" color="textDim" px={inset ?? undefined}>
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

/** The band's opening row, and the rule under it. The rule is the header's
 *  own, so a band written without a header carries none. Over a band of rows,
 *  whose card already draws its edge, the row lines up with the rows' text
 *  and draws no rule. */
function Header({ children }: Readonly<{ children: ReactNode }>) {
  const inset = useContext(ListInset);
  const line = (
    <Box row wrap align="center" gap={12} px={inset ?? undefined}>
      {children}
    </Box>
  );
  if (inset !== null) {
    return line;
  }
  return (
    <Box gap={12}>
      {line}
      <Divider />
    </Box>
  );
}

// A band sits under whatever titles the screen it is on, so it is a level-2
// heading. `aria-level` is react-native-web's prop: React Native's types stop
// at what its own platforms read, and a header given no level renders as an
// <h1>, which is the screen's.
const BAND_HEADING = { accessibilityRole: 'header', 'aria-level': 2 } as TextProps;

/** The overline naming the band, and the band's heading to assistive tech. It
 *  takes what its line leaves, so actions that fit beside it sit at the far end. */
function Title({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Text {...BAND_HEADING} variant="overline" color="textDim" grow={1}>
      {children}
    </Text>
  );
}

/** The band's controls: at the far end of the title's line when they fit
 *  there, else at the start of their own line, as on a phone. */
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
 * A titled band: an overline, a rule, the content under both, and a note
 * under the content. A band whose content is one `<ListRow.Group>`, a direct
 * child, is a list of settings: no rule, and its title and note line up with
 * what the rows lead with, their text or their icon.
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
