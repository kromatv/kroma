import type { Highlight } from '@kromatv/client/releases';
import { Box, useBreakpoint } from '@kromatv/ui/kit';
import { HighlightCard } from '#web/features/releases/highlight-card.component';
import { highlightLayout } from '#web/features/releases/release-model';

export function HighlightGrid({ highlights }: Readonly<{ highlights: readonly Highlight[] }>) {
  const columns = useBreakpoint() === 'base' ? 1 : 2;
  if (highlights.length === 0) {
    return null;
  }
  const { lead, rows } = highlightLayout(highlights, columns);
  return (
    <Box gap={16}>
      {lead ? <HighlightCard highlight={lead} lead /> : null}
      {rows.map((row) => (
        <Box key={row.map(({ title }) => title).join('\n')} row gap={16}>
          {row.map((highlight) => (
            <Box key={highlight.title} flex>
              <HighlightCard highlight={highlight} />
            </Box>
          ))}
          {row.length < columns ? <Box flex /> : null}
        </Box>
      ))}
    </Box>
  );
}
