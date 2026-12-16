import { type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Surface, type SurfaceProps } from '#ui/components/atoms/surface';
import { Text } from '#ui/components/atoms/text';
import { style } from '#ui/core';
import type { CornerValue } from '#ui/core/tokens/layout';
import { partContext } from '#ui/lib/parts/part-context';
import { sortParts } from '#ui/lib/parts/parts';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';

type CardSize = 'sm' | 'md';

const SPACING: Readonly<Record<CardSize, number>> = { sm: 16, md: 24 };

const CARD_RADIUS = 'xl';

const [CardContext, useCard] = partContext<{ spacing: number }>('Card.Root');

interface CardRootProps extends Omit<SurfaceProps, 'pad' | 'members' | 'children'> {
  /** The spacing step: 24 between the bands and around them, or 16 at `sm`. */
  size?: CardSize;
  /** The gap between the bands and their inset from the card's edge, in px.
   *  Overrides the one `size` gives. */
  spacing?: number;
  /** A `Header`, `Body` and `Footer` are inset by `spacing`; a `Media` goes to
   *  the top, edge to edge. Anything else is drawn where it is written, edge to
   *  edge. Only DIRECT children are sorted. */
  children?: ReactNode;
}

function cornerOf(radius: CardRootProps['radius']): CornerValue {
  return typeof radius === 'string' || typeof radius === 'number' ? radius : CARD_RADIUS;
}

function Root({ size = 'md', spacing, children, ...surface }: Readonly<CardRootProps>) {
  const inset = spacing ?? SPACING[size];
  const [media, rest] = sortParts(children, Media);
  const card = useMemo(() => ({ spacing: inset }), [inset]);
  return (
    <Surface
      overflow="hidden"
      {...surface}
      pad="none"
      gap={inset}
      pt={media.length > 0 ? 0 : inset}
      pb={inset}
    >
      <RingScope placement="outside" corner={cornerOf(surface.radius)} inset={inset}>
        <CardContext value={card}>
          {media}
          {rest}
        </CardContext>
      </RingScope>
    </Surface>
  );
}

/** The picture at the top of the card, run to its edges and clipped to its
 *  corners. */
function Media({ children }: Readonly<{ children: ReactNode }>) {
  useCard('Media');
  return <Box>{children}</Box>;
}

/** The card's opening band: a title column, with the `Actions` pinned to its
 *  end. */
function Header({ children }: Readonly<{ children: ReactNode }>) {
  const { spacing } = useCard('Header');
  const [actions, column] = sortParts(children, Actions);
  return (
    <Box row align="flex-start" gap={12} px={spacing}>
      <Box flex minW={0} gap={4}>
        {column}
      </Box>
      {actions}
    </Box>
  );
}

/** Names the card, and is its heading to assistive tech. */
function Title(props: Readonly<{ children: ReactNode }>) {
  return <Text variant="cardTitle" accessibilityRole="header" {...props} />;
}

/** The title's second line: what the card is for, in a sentence. */
function Subtitle(props: Readonly<{ children: ReactNode }>) {
  return <Text variant="body" color="textDim" {...props} />;
}

/** The card's controls, at the end of its header. */
function Actions(props: Readonly<{ children: ReactNode }>) {
  return <Box row align="center" gap={8} style={KEEP} {...props} />;
}

/** What the card is about, between its header and its footer. A string is set
 *  in the body role; anything else is drawn as it was written. */
function Body({ children }: Readonly<{ children: ReactNode }>) {
  const { spacing } = useCard('Body');
  return (
    <Box px={spacing}>
      {typeof children === 'string' ? <Text color="textMuted">{children}</Text> : children}
    </Box>
  );
}

/** The card's closing band: a row, usually of buttons. */
function Footer({ children }: Readonly<{ children: ReactNode }>) {
  const { spacing } = useCard('Footer');
  return (
    <Box row align="center" gap={8} px={spacing}>
      {children}
    </Box>
  );
}

const KEEP = style({ flexShrink: 0 });

/**
 * A surface that frames one subject: a header, a body and a footer, with a
 * picture over the top where it has one.
 *
 * ```tsx
 * <Card.Root>
 *   <Card.Header>
 *     <Card.Title>Login to your account</Card.Title>
 *     <Card.Subtitle>Enter your email below to login to your account</Card.Subtitle>
 *     <Card.Actions>
 *       <Button variant="ghost" size="sm" label="Sign Up" />
 *     </Card.Actions>
 *   </Card.Header>
 *   <Card.Body>
 *     <Field.Root label="Email">
 *       <Field.Input type="email" />
 *     </Field.Root>
 *   </Card.Body>
 *   <Card.Footer>
 *     <Button label="Login" />
 *   </Card.Footer>
 * </Card.Root>
 * ```
 */
const Card = { Root, Media, Header, Title, Subtitle, Actions, Body, Footer };

export type { CardRootProps, CardSize };
export { Card };
