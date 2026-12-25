import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  type BoxProps,
  Button,
  type ButtonProps,
  Divider,
  GuidedFlow,
  type GuidedFlowMoveProps,
  Row,
  Surface,
  styles,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { type ComponentType, createContext, type ReactNode, useContext } from 'react';

type Band = Readonly<{ children?: ReactNode }>;
type Line = Readonly<{ children: ReactNode }>;
type Move = Readonly<GuidedFlowMoveProps>;

const s = styles({
  header: { gap: 8, pb: 4, '@md': { px: 28, pt: 28 } },
  panel: { gap: 20, py: 20, '@md': { px: 28 } },
  footer: { align: 'center', wrap: true, gap: 12, py: 16, '@md': { px: 28 } },
});

const MOVE = {
  previous: { face: { variant: 'ghost', icon: 'chevron-left' }, word: 'common.back' },
  next: { face: { iconRight: 'arrow-right' }, word: 'flow.continue' },
} as const satisfies Record<string, { face: Partial<ButtonProps>; word: MessageKey }>;

const InConsole = createContext(false);

function ConsoleHeader({ children }: Band) {
  return <Box style={s.header}>{children}</Box>;
}

function ConsoleTitle({ children }: Line) {
  return (
    <Text variant="h2" accessibilityRole="header">
      {children}
    </Text>
  );
}

function ConsoleSubtitle({ children }: Line) {
  return <Text color="textMuted">{children}</Text>;
}

function ConsolePanel({ children }: Band) {
  return <Box style={s.panel}>{children}</Box>;
}

function ConsoleFooter({ children }: Band) {
  return (
    <>
      <Divider />
      <Row style={s.footer}>{children}</Row>
    </>
  );
}

function ConsoleActions({ children }: Band) {
  return (
    <Row align="center" justify="flex-end" wrap gap={8} ms="auto" shrink={1} minW={0}>
      {children}
    </Row>
  );
}

function consoleMove(way: keyof typeof MOVE) {
  return function ConsoleMove({ label, ...press }: Move) {
    const t = useT();
    const { face, word } = MOVE[way];
    return <Button {...face} {...press} label={label ?? t(word)} />;
  };
}

function framed<P extends object>(ConsolePart: ComponentType<P>, GuidedPart: ComponentType<P>) {
  return function FramePart(props: P) {
    return useContext(InConsole) ? <ConsolePart {...props} /> : <GuidedPart {...props} />;
  };
}

/** The parts an import screen is written in. Inside a `GuidedFlow.Root`, as
 * the setup draws them, they are the guided flow's own; inside a
 * `<ConsoleFrame>` they lay the screen out in the admin console's card. */
export const ImportFrame = {
  Header: framed(ConsoleHeader, GuidedFlow.Header),
  Title: framed(ConsoleTitle, GuidedFlow.Title),
  Subtitle: framed(ConsoleSubtitle, GuidedFlow.Subtitle),
  Panel: framed(ConsolePanel, GuidedFlow.Panel),
  Footer: framed(ConsoleFooter, GuidedFlow.Footer),
  Previous: framed(consoleMove('previous'), GuidedFlow.Previous),
  Actions: framed(ConsoleActions, GuidedFlow.Actions),
  Next: framed(consoleMove('next'), GuidedFlow.Next),
};

function Card(region: Readonly<BoxProps>) {
  return <Surface pad="none" {...region} />;
}

/** One import screen in the admin console: a card as wide as the room it is
 * given and as tall as what it holds, so the page scrolls rather than the
 * screen. On a phone it stands on the page itself, with no card around it. */
export function ConsoleFrame({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  const Ground = useBreakpoint() === 'base' ? Box : Card;
  return (
    <InConsole.Provider value>
      <Ground role="region" accessibilityLabel={label}>
        {children}
      </Ground>
    </InConsole.Provider>
  );
}
