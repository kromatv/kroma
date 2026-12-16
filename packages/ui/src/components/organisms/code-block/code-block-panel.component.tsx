import { type ReactNode, useMemo } from 'react';
import { ScrollView } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { directChildren, partsOf } from '#ui/lib/parts/parts';
import { useCodeBlock } from './code-block-context';
import { Line } from './code-block-line.component';
import { Columns, type Drawn, Wrapped } from './code-block-rows.component';
import { isDiff, type ListedLine, numberLabels, plainListing } from './code-listing';
import type { Token } from './code-tokens';
import { type CodeLanguage, useCodeLines } from './use-code-lines.hook';

interface CodeBlockPanelProps {
  /** One string, or a <CodeBlock.Line> per line. A string drops its blank end lines. */
  children?: ReactNode;
  /** Defaults to `text`. */
  language?: CodeLanguage;
  /** A column that stays put while the code scrolls sideways under it. */
  lineNumbers?: boolean;
  /** The number of the first line. Defaults to 1. */
  startLine?: number;
  wrap?: boolean;
  /** The px past which the panel scrolls. Left out, it grows with its code. */
  maxHeight?: number;
}

const NO_TOKENS: readonly Token[] = [];

function textOf(children: ReactNode): string {
  return directChildren(children)
    .filter((child): child is string => typeof child === 'string')
    .join('');
}

function listingOf(children: ReactNode): readonly ListedLine[] {
  const written = partsOf(children, Line);
  if (written.length === 0) {
    return plainListing(textOf(children));
  }
  return written.map((line) => ({
    text: line.props.children,
    variant: line.props.variant ?? 'default',
  }));
}

function useDrawn(children: ReactNode, language: CodeLanguage): readonly Drawn[] {
  const lines = useMemo(() => listingOf(children), [children]);
  const rows = useCodeLines(lines.map((line) => line.text).join('\n'), language);
  return lines.map((line, at) => ({ line, tokens: rows[at] ?? NO_TOKENS }));
}

/** The listing itself: the code, its line numbers and its marks. It is read
 *  left to right in every language, and owns both of its scroll axes. */
function Panel({
  children,
  language = 'text',
  lineNumbers = false,
  startLine = 1,
  wrap = false,
  maxHeight,
}: Readonly<CodeBlockPanelProps>) {
  const s = useStyles(sDefinition);
  const { size, tone, floating } = useCodeBlock('Panel');
  const drawn = useDrawn(children, language);
  const numbers = lineNumbers ? numberLabels(startLine, drawn.length) : null;
  const diff = drawn.some((row) => isDiff(row.line));
  const Layout = wrap ? Wrapped : Columns;
  return (
    <Box dir="ltr">
      <ScrollView
        style={[s.scrollY, { maxHeight }]}
        contentContainerStyle={size === 'sm' ? s.bodySm : s.bodyMd}
      >
        <Layout drawn={drawn} numbers={numbers} look={{ size, tone, diff, floating, wrap }} />
      </ScrollView>
    </Box>
  );
}

const sDefinition = styles({
  scrollY: { grow: 0 },
  bodyMd: { py: 14 },
  bodySm: { py: 10 },
});

export type { CodeBlockPanelProps };
export { Panel };
