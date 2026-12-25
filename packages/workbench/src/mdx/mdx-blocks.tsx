import {
  Box,
  type BoxProps,
  CodeBlock,
  CopyButton,
  Divider,
  List,
  resolveStyles,
  type StyleScope,
  styles,
  Table,
  type TextProps,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';

import { space } from '@kromatv/ui/tokens';
import { Children, createContext, isValidElement, type ReactNode, useContext } from 'react';
import { BODY, Prose, runs, TaskBox } from './mdx-marks';
import { useSection } from './outline';
import { SectionAnchor } from './section-anchor.component';

/**
 * The two widths a document is written across.
 *
 * `prose` is where ninety characters land at the body role's size, which is
 * where the eye starts losing the start of the next line. It is a CAP and never
 * a width, so a narrower document - a story's prose in the inspector - never
 * notices it. A figure is not read a line at a time and takes more room; past
 * `figure` it stops being a figure and becomes a banner.
 */
const MEASURE = { prose: 760, figure: 1100 } as const;

// More space above a heading than below, so it belongs to the text it opens.
const BLOCK = { mb: space[3], '@md': { mb: space[4] } };
const SECTION_ABOVE = space[6];
const SECTION_ABOVE_MD = space[10];

const s = styles({
  block: { maxW: MEASURE.prose, ...BLOCK },
  h1: {
    maxW: MEASURE.prose,
    mt: SECTION_ABOVE,
    mb: space[2],
    '@md': { mt: SECTION_ABOVE_MD, mb: space[3] },
  },
  h2: {
    maxW: MEASURE.prose,
    mt: SECTION_ABOVE,
    pt: space[3],
    mb: space[2],
    borderTopWidth: 1,
    borderTopColor: 'border',
    '@md': { mt: SECTION_ABOVE_MD, pt: space[4], mb: space[3] },
  },
  h3: { maxW: MEASURE.prose, mt: space[4], mb: space[1], '@md': { mt: space[6], mb: space[2] } },
  h4: { maxW: MEASURE.prose, mt: space[3], mb: space[1], '@md': { mt: space[5], mb: space[2] } },
  list: { maxW: MEASURE.prose, ...BLOCK },
  quote: {
    maxW: MEASURE.prose,
    gap: space[3],
    py: space[2],
    pe: space[3],
    bg: 'surface1',
    radius: 'sm',
    ...BLOCK,
  },
  quoteRule: { w: 2, radius: 'pill' },
  figure: {
    maxW: MEASURE.figure,
    mt: space[1],
    mb: space[4],
    '@md': { mt: space[2], mb: space[6] },
  },
  rule: { maxW: MEASURE.prose, my: space[4], '@md': { my: space[8] } },
  footnotes: {
    maxW: MEASURE.prose,
    mt: SECTION_ABOVE,
    pt: space[4],
    opacity: 0.8,
    borderTopWidth: 1,
    borderTopColor: 'border',
    '@md': { mt: SECTION_ABOVE_MD },
  },
});

/**
 * The figure block: the one measure and the one rhythm every part of a document
 * that is not a line of prose sits in - a table, a fenced sample, and anything a
 * page embeds of its own.
 *
 * Exported because a `.page.mdx` embeds components this map never sees, and a
 * page that spaces one by hand is a page with a rhythm of its own.
 */
function DocFigure({
  children,
  onLayout,
}: Readonly<{ children?: ReactNode; onLayout?: BoxProps['onLayout'] }>) {
  return (
    <Box style={s.figure} onLayout={onLayout}>
      {children}
    </Box>
  );
}

function Paragraph({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <Prose variant={BODY.variant} color={BODY.color} style={s.block}>
      {children}
    </Prose>
  );
}

// Read at render, so a change of theme reaches them.
function frameFor(level: number, scope: StyleScope) {
  if (level <= 1) {
    return resolveStyles(s, scope).h1;
  }
  if (level === 2) {
    return resolveStyles(s, scope).h2;
  }
  return level === 3 ? resolveStyles(s, scope).h3 : resolveStyles(s, scope).h4;
}

function heading(level: number, variant: TextProps['variant'], color: TextProps['color']) {
  return function Heading({ children }: Readonly<{ children?: ReactNode }>) {
    const scope = useStyleScope();
    useThemeVersion();

    const { id, onLayout } = useSection(level, children);
    return (
      <Box
        row
        wrap
        align="center"
        gapX={space[2]}
        style={frameFor(level, scope)}
        onLayout={onLayout}
      >
        <Box shrink={1}>
          <Prose variant={variant} color={color}>
            {children}
          </Prose>
        </Box>
        {id ? <SectionAnchor id={id} /> : null}
      </Box>
    );
  };
}

function BulletList({ children }: Readonly<{ children?: ReactNode }>) {
  // The items draw their own marks in a guidance card, so the list is a plain column.
  const tone = useContext(GuidelineToneContext);
  if (tone) {
    return <Box gap={space[2]}>{children}</Box>;
  }
  return (
    <Box style={s.list}>
      <List.Root>{children}</List.Root>
    </Box>
  );
}

function OrderedList({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <Box style={s.list}>
      <List.Root ordered>{children}</List.Root>
    </Box>
  );
}

// A GFM task arrives as a checkbox and its text: the item takes the state and drops the box, or it
// would draw under a bullet.
function splitTask(children: ReactNode): { checked?: boolean; rest: ReactNode[] } {
  const all = Children.toArray(children);
  const at = all.findIndex((child) => isValidElement(child) && child.type === TaskBox);
  const box = all[at];
  if (!isValidElement<{ checked?: boolean }>(box)) {
    return { rest: all };
  }
  return {
    checked: Boolean(box.props.checked),
    rest: [...all.slice(0, at), ...all.slice(at + 1)],
  };
}

/** Inside a story's `<Do>`/`<Dont>` card, which tone the card carries. Null
 * everywhere else, which is every other list in a document. */
const GuidelineToneContext = createContext<'do' | 'dont' | null>(null);

function GuidelineItem({ good, children }: Readonly<{ good: boolean; children?: ReactNode }>) {
  return (
    <Box row gap={9} align="flex-start">
      <Box w={4} h={4} mt={7} shrink={0} radius="pill" bg={good ? 'success' : 'danger'} />
      <Box flex>{runs(children)}</Box>
    </Box>
  );
}

function ListItem({ children }: Readonly<{ children?: ReactNode }>) {
  const tone = useContext(GuidelineToneContext);
  if (tone) {
    return <GuidelineItem good={tone === 'do'}>{children}</GuidelineItem>;
  }
  const task = splitTask(children);
  return <List.Item checked={task.checked}>{runs(task.rest)}</List.Item>;
}

function Quote({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <Box row style={s.quote}>
      <Box bg="accent" style={s.quoteRule} />
      <Box flex>{runs(children)}</Box>
    </Box>
  );
}

function Rule() {
  return (
    <Box style={s.rule}>
      <Divider />
    </Box>
  );
}

// MDX emits `<pre><code className="language-tsx">`, so both are one level down.
function codeOf(children: ReactNode): string {
  const only = Children.toArray(children)[0];
  if (typeof only === 'string') {
    return only;
  }
  if (isValidElement<{ children?: ReactNode }>(only) && typeof only.props.children === 'string') {
    return only.props.children;
  }
  return '';
}

function Pre({ children }: Readonly<{ children?: ReactNode }>) {
  const code = codeOf(children).trim();
  return (
    <DocFigure>
      <CodeBlock.Root>
        <CodeBlock.Actions>
          <CopyButton value={code} iconOnly label="Copy the code" />
        </CodeBlock.Actions>
        <CodeBlock.Panel language="tsx" lineNumbers={code.includes('\n')} maxHeight={320}>
          {code}
        </CodeBlock.Panel>
      </CodeBlock.Root>
    </DocFigure>
  );
}

function DocTable({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <DocFigure>
      <Table.Root>{children}</Table.Root>
    </DocFigure>
  );
}

function Cell({ children }: Readonly<{ children?: ReactNode }>) {
  return <Table.Cell>{runs(children)}</Table.Cell>;
}

function HeadCell({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <Table.Cell>
      <Prose variant="label" color="text">
        {children}
      </Prose>
    </Table.Cell>
  );
}

// GFM puts the footnotes in a <section>.
function Aside({ children }: Readonly<{ children?: ReactNode }>) {
  return <Box style={s.footnotes}>{children}</Box>;
}

export {
  Aside,
  BulletList,
  Cell,
  DocFigure,
  DocTable,
  GuidelineToneContext,
  HeadCell,
  heading,
  ListItem,
  MEASURE,
  OrderedList,
  Paragraph,
  Pre,
  Quote,
  Rule,
};
