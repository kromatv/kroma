import type { MediaItem } from '@kromatv/client/media';
import { fileFacts } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, DataField, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { SectionRoom } from '../home/shapes/section-room.component';

const s = styles({
  frame: { mt: 40, '@lg': { mt: 56 } },
  facts: { row: true, wrap: true, gapY: 20, py: 20, borderTopWidth: 1, borderTopColor: 'border' },
  fact: { w: '50%', pe: 16, '@md': { w: '25%' } },
});

interface FileFactsProps {
  item: MediaItem;
  /** What else is told of the title, under its file. */
  children?: ReactNode;
}

/** What the file a title plays offers, in words: its picture, its sound and its languages. Nothing
 *  for a file not told of. */
export function FileFacts({ item, children }: Readonly<FileFactsProps>) {
  const t = useT();
  const facts = fileFacts(t, item);
  if (facts.length === 0 && !children) {
    return null;
  }
  return (
    <SectionRoom>
      {({ gutters }) => (
        <Box style={[s.frame, gutters]}>
          {facts.length > 0 ? (
            <Box style={s.facts}>
              {facts.map(({ label, value }) => (
                <Box key={label} style={s.fact}>
                  <DataField.Root size="md">
                    <DataField.Label>{label}</DataField.Label>
                    <DataField.Value>{value}</DataField.Value>
                  </DataField.Root>
                </Box>
              ))}
            </Box>
          ) : null}
          {children}
        </Box>
      )}
    </SectionRoom>
  );
}
