import { type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { sortParts } from '#ui/lib/parts/parts';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import {
  CodeBlockContext,
  type CodeBlockSize,
  type CodeBlockTone,
  useCodeBlock,
} from './code-block-context';
import { Line } from './code-block-line.component';
import { Panel } from './code-block-panel.component';

interface CodeBlockRootProps {
  /** Defaults to `md`. */
  size?: CodeBlockSize;
  /** Defaults to `neutral`. */
  tone?: CodeBlockTone;
  /** A DIRECT <CodeBlock.Actions> floats over the panel's top end, not in a header. */
  children?: ReactNode;
}

function Root({ size = 'md', tone = 'neutral', children }: Readonly<CodeBlockRootProps>) {
  const s = useStyles(sDefinition);
  const [floating, rest] = sortParts(children, Actions);
  const afloat = floating.length > 0;
  const value = useMemo(() => ({ size, tone, floating: afloat }), [size, tone, afloat]);
  return (
    <CodeBlockContext value={value}>
      <RingScope placement="inside">
        <Box radius="xl" style={[s.frame, tone === 'danger' ? s.frameDanger : s.frameNeutral]}>
          {afloat ? (
            <Box absolute style={size === 'sm' ? s.floatSm : s.floatMd}>
              {floating}
            </Box>
          ) : null}
          {rest}
        </Box>
      </RingScope>
    </CodeBlockContext>
  );
}

interface CodeBlockSectionProps {
  children?: ReactNode;
}

function Band({ part, children }: Readonly<CodeBlockSectionProps & { part: 'Header' | 'Footer' }>) {
  const s = useStyles(sDefinition);
  const { size, tone } = useCodeBlock(part);
  return (
    <Box
      style={[
        part === 'Header' ? s.header : s.footer,
        size === 'sm' ? s.bandSm : s.bandMd,
        tone === 'danger' ? s.ruleDanger : s.ruleNeutral,
      ]}
    >
      {children}
    </Box>
  );
}

/** The band over the panel: a <CodeBlock.Title> and its <CodeBlock.Actions>.
 *  It follows the page's direction, where the panel is always left to right. */
function Header({ children }: Readonly<CodeBlockSectionProps>) {
  return <Band part="Header">{children}</Band>;
}

interface CodeBlockTitleProps {
  icon?: IconName;
  /** Cut short at the end when the header runs out of room. */
  children: string;
}

/** What the code is: a file's path, or the program that printed it. */
function Title({ icon, children }: Readonly<CodeBlockTitleProps>) {
  const s = useStyles(sDefinition);
  const { tone } = useCodeBlock('Title');
  const ink = tone === 'danger' ? 'dangerHover' : 'textMuted';
  return (
    <Box style={s.title}>
      {icon ? <Icon name={icon} size={14} color={ink} /> : null}
      <Text variant="meta" color={ink} lines={1} style={s.titleText}>
        {children}
      </Text>
    </Box>
  );
}

/** The controls the block offers: copy, wrap, download. At the end of a
 *  header, or over the panel's top end where there is none. */
function Actions({ children }: Readonly<CodeBlockSectionProps>) {
  const s = useStyles(sDefinition);
  useCodeBlock('Actions');
  return <Box style={s.actions}>{children}</Box>;
}

/** The band under the panel, for what follows the code: a show more. */
function Footer({ children }: Readonly<CodeBlockSectionProps>) {
  return <Band part="Footer">{children}</Band>;
}

const sDefinition = styles({
  frame: { overflow: 'hidden', alignSelf: 'stretch' },
  frameNeutral: { bg: 'surface2', border: 'border' },
  frameDanger: { bg: 'danger/10', border: 'danger/25' },
  floatMd: { top: 6, end: 6, z: 1 },
  floatSm: { top: 3, end: 3, z: 1 },
  header: { row: true, align: 'center', gap: 8, borderBottomWidth: 1 },
  footer: { row: true, align: 'center', justify: 'center', gap: 8, borderTopWidth: 1 },
  bandMd: { ps: 14, pe: 6, minH: 40 },
  bandSm: { ps: 10, pe: 3, minH: 32 },
  ruleNeutral: { borderColor: 'border' },
  ruleDanger: { borderColor: 'danger/25' },
  title: { row: true, align: 'center', gap: 6, flex: true, minW: 0 },
  titleText: { shrink: 1 },
  actions: { row: true, align: 'center', gap: 2, marginStart: 'auto' },
});

/**
 * Code, terminal output, a log or a diff, with an optional header, line
 * numbers and marked lines. The panel is painted through <Text> and <Box>,
 * because there is no HTML on a television; `language="tsx"` parses it with
 * Lezer and colours it with the theme's own tokens.
 *
 * ```tsx
 * <CodeBlock.Root>
 *   <CodeBlock.Header>
 *     <CodeBlock.Title icon="terminal-2">Terminal</CodeBlock.Title>
 *     <CodeBlock.Actions>
 *       <CopyButton value={output} iconOnly label="Copy" />
 *     </CodeBlock.Actions>
 *   </CodeBlock.Header>
 *   <CodeBlock.Panel>{output}</CodeBlock.Panel>
 * </CodeBlock.Root>
 * ```
 */
const CodeBlock = { Root, Header, Title, Actions, Panel, Line, Footer };

export type { CodeBlockLineProps } from './code-block-line.component';
export type { CodeBlockPanelProps } from './code-block-panel.component';
export type { CodeLineVariant } from './code-listing';
export type { CodeLanguage } from './use-code-lines.hook';
export type {
  CodeBlockRootProps,
  CodeBlockSectionProps,
  CodeBlockSize,
  CodeBlockTitleProps,
  CodeBlockTone,
};
export { CodeBlock };
