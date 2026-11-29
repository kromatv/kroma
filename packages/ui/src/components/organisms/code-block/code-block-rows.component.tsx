import { ScrollView } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { fontSizes } from '#ui/core/tokens';
import type { CodeBlockSize, CodeBlockTone } from './code-block-context';
import { type CodeLineVariant, DIFF_MARK, type ListedLine } from './code-listing';
import type { Token, TokenKind } from './code-tokens';

interface Look {
  size: CodeBlockSize;
  tone: CodeBlockTone;
  diff: boolean;
  floating: boolean;
  wrap: boolean;
}

interface Drawn {
  line: ListedLine;
  tokens: readonly Token[];
}

interface LayoutProps {
  drawn: readonly Drawn[];
  numbers: readonly string[] | null;
  look: Look;
}

function Columns({ drawn, numbers, look }: Readonly<LayoutProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box row>
      {numbers ? (
        <Box>
          {numbers.map((label, at) => (
            // oxlint-disable-next-line react/no-array-index-key -- positional by nature
            <LineNumber key={at} label={label} variant={drawn[at]?.line.variant} size={look.size} />
          ))}
        </Box>
      ) : null}
      <ScrollView horizontal style={s.scrollX} contentContainerStyle={s.codeCol}>
        {drawn.map((row, at) => (
          // oxlint-disable-next-line react/no-array-index-key -- positional by nature
          <CodeLine key={at} row={row} look={look} />
        ))}
      </ScrollView>
    </Box>
  );
}

function Wrapped({ drawn, numbers, look }: Readonly<LayoutProps>) {
  const s = useStyles(sDefinition);
  return (
    <Box>
      {drawn.map((row, at) => (
        // oxlint-disable-next-line react/no-array-index-key -- positional by nature
        <Box key={at} style={s.wrappedRow}>
          {numbers ? (
            <LineNumber label={numbers[at]} variant={row.line.variant} size={look.size} />
          ) : null}
          <CodeLine row={row} look={look} />
        </Box>
      ))}
    </Box>
  );
}

interface LineNumberProps {
  label: string | undefined;
  variant: CodeLineVariant | undefined;
  size: CodeBlockSize;
}

function LineNumber({ label, variant = 'default', size }: Readonly<LineNumberProps>) {
  const m = useStyles(size === 'sm' ? smDefinition : mdDefinition);
  const tint = useStyles(tintDefinition);
  return (
    <Box style={[m.gutter, variant === 'default' ? null : tint[variant]]}>
      <Text style={m.number} color="textDim">
        {label}
      </Text>
    </Box>
  );
}

function CodeLine({ row, look }: Readonly<{ row: Drawn; look: Look }>) {
  const m = useStyles(look.size === 'sm' ? smDefinition : mdDefinition);
  const s = useStyles(sDefinition);
  const tint = useStyles(tintDefinition);
  const { variant } = row.line;
  return (
    <Box
      style={[
        look.wrap ? s.lineWrapped : s.line,
        m.line,
        look.floating ? m.clear : null,
        variant === 'default' ? null : tint[variant],
      ]}
    >
      {look.diff ? (
        <Text style={[m.text, tint[`${variant}Mark`]]}>{`${DIFF_MARK[variant]} `}</Text>
      ) : null}
      <Tokens tokens={row.tokens} look={look} />
    </Box>
  );
}

function Tokens({ tokens, look }: Readonly<{ tokens: readonly Token[]; look: Look }>) {
  const m = useStyles(look.size === 'sm' ? smDefinition : mdDefinition);
  const s = useStyles(sDefinition);
  const ink = useStyles(look.size === 'sm' ? inkSmDefinition : inkMdDefinition);
  const inkOf = (kind: TokenKind) =>
    kind === 'plain' && look.tone === 'danger' ? ink.danger : ink[kind];
  return (
    <Text style={[m.text, look.wrap ? s.code : null]}>
      {tokens.length === 0
        ? ' '
        : tokens.map((token, at) => (
            // oxlint-disable-next-line react/no-array-index-key -- positional by nature
            <Text key={at} style={inkOf(token.kind)}>
              {token.text}
            </Text>
          ))}
    </Text>
  );
}

const MD_TEXT = { font: 'mono', fontSize: fontSizes.captionRaised, lineHeight: 19 } as const;

const SM_TEXT = { font: 'mono', fontSize: fontSizes.overlineRaised, lineHeight: 17 } as const;

const inkMdDefinition = styles({
  plain: { ...MD_TEXT, color: 'text' },
  danger: { ...MD_TEXT, color: 'dangerHover' },
  tag: { ...MD_TEXT, color: 'accent' },
  attr: { ...MD_TEXT, color: 'info' },
  string: { ...MD_TEXT, color: 'h265' },
  keyword: { ...MD_TEXT, color: 'hdr' },
  number: { ...MD_TEXT, color: 'h265' },
  brace: { ...MD_TEXT, color: 'textDim' },
  comment: { ...MD_TEXT, color: 'textDim' },
});

const inkSmDefinition = styles({
  plain: { ...SM_TEXT, color: 'text' },
  danger: { ...SM_TEXT, color: 'dangerHover' },
  tag: { ...SM_TEXT, color: 'accent' },
  attr: { ...SM_TEXT, color: 'info' },
  string: { ...SM_TEXT, color: 'h265' },
  keyword: { ...SM_TEXT, color: 'hdr' },
  number: { ...SM_TEXT, color: 'h265' },
  brace: { ...SM_TEXT, color: 'textDim' },
  comment: { ...SM_TEXT, color: 'textDim' },
});

const tintDefinition = styles({
  highlighted: { bg: 'accent/12' },
  added: { bg: 'success/12' },
  removed: { bg: 'danger/12' },
  defaultMark: { color: 'textDim' },
  highlightedMark: { color: 'textDim' },
  addedMark: { color: 'success' },
  removedMark: { color: 'danger' },
});

const sDefinition = styles({
  scrollX: { flex: true, minW: 0 },
  codeCol: { grow: 1, shrink: 0, flexDirection: 'column' },
  wrappedRow: { row: true },
  line: { row: true },
  lineWrapped: { row: true, flex: true, minW: 0 },
  code: { shrink: 1 },
});

const mdDefinition = styles({
  text: MD_TEXT,
  number: { font: 'mono', fontSize: fontSizes.overlineRaised, lineHeight: 19, opacity: 0.6 },
  gutter: { ps: 14, pe: 12, borderEndWidth: 1, borderEndColor: 'border' },
  line: { ps: 14, pe: 14 },
  clear: { pe: 44 },
});

const smDefinition = styles({
  text: SM_TEXT,
  number: { font: 'mono', fontSize: fontSizes.micro, lineHeight: 17, opacity: 0.6 },
  gutter: { ps: 10, pe: 8, borderEndWidth: 1, borderEndColor: 'border' },
  line: { ps: 10, pe: 10 },
  clear: { pe: 40 },
});

export type { Drawn };
export { Columns, Wrapped };
