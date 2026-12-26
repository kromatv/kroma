import type { Highlight } from '@kromatv/client/releases';
import { useT } from '@kromatv/ui';
import { Box, type FocusHandle, Icon, ScrollArea, Text } from '@kromatv/ui/kit';
import type { Ref } from 'react';
import { HighlightCard, HighlightMark } from '#tv/features/releases/highlight-card.component';
import { ROW_ICON } from '#tv/features/releases/release-row-list.component';
import { type ReleaseRow, rowLabel } from '#tv/features/releases/release-rows';

const PANE_MAX_W = 1016;

interface ReleasePaneProps {
  row: ReleaseRow;
  focusHandle: Ref<FocusHandle>;
}

export function ReleasePane({ row, focusHandle }: Readonly<ReleasePaneProps>) {
  return (
    <Box flex minH={0} maxW={PANE_MAX_W} pb={64}>
      {row.kind === 'highlight' ? (
        <HighlightPane highlight={row.highlight} />
      ) : (
        <LinesPane row={row} focusHandle={focusHandle} />
      )}
    </Box>
  );
}

function HighlightPane({ highlight }: Readonly<{ highlight: Highlight }>) {
  return (
    <>
      {highlight.image ? <HighlightCard highlight={highlight} /> : <HighlightMark />}
      <Text variant="headingTv" mt={28}>
        {highlight.title}
      </Text>
      <Text variant="bodyTv" color="text/82" maxW={900} mt={12}>
        {highlight.body}
      </Text>
    </>
  );
}

type LinesRow = Extract<ReleaseRow, { lines: readonly string[] }>;

interface LinesPaneProps extends Pick<ReleasePaneProps, 'focusHandle'> {
  row: LinesRow;
}

function LinesPane({ row, focusHandle }: Readonly<LinesPaneProps>) {
  const label = rowLabel(row, useT());
  return (
    <ScrollArea
      focusable
      focusHandle={focusHandle}
      label={label}
      shrink={1}
      radius="2xl"
      bg="surface1"
      border="border"
    >
      <Box px={40} py={36}>
        <Text variant="headingTv">{label}</Text>
        <Box mt={24} gap={18}>
          {row.lines.map((line) => (
            <ReleaseLine key={line} kind={row.kind}>
              {line}
            </ReleaseLine>
          ))}
        </Box>
      </Box>
    </ScrollArea>
  );
}

interface ReleaseLineProps extends Pick<LinesRow, 'kind'> {
  children: string;
}

function ReleaseLine({ kind, children }: Readonly<ReleaseLineProps>) {
  return (
    <Box row gap={16}>
      <Box mt={3}>
        <Icon name={ROW_ICON[kind]} size={24} color={kind === 'fixed' ? 'success' : 'glyph'} />
      </Box>
      <Box flex>
        <Text variant="bodyTv" color="text/82">
          {children}
        </Text>
      </Box>
    </Box>
  );
}
