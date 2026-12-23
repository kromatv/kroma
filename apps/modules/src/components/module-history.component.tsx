import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Divider } from '@kromatv/ui/kit/atoms/divider';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { useState } from 'react';
import type { VersionRow } from '#site/lib/history';
import { mb } from '#site/lib/ui';

const SHOWN = 10;

interface HistoryRowProps {
  row: VersionRow;
  newest: boolean;
}

function HistoryRow({ row, newest }: Readonly<HistoryRowProps>) {
  const released = row.publishedAt ? row.publishedAt.slice(0, 10) : row.tag;
  return (
    <Row gap={16} px={18} py={14} wrap align="center">
      <Box shrink={0} basis={90}>
        <Badge tone={newest ? 'success' : 'neutral'}>v{row.version}</Badge>
      </Box>
      <Box grow={1} shrink={1} basis={200} minW={0}>
        <Text color="textDim" variant="meta" lines={1}>
          {row.size ? `${released} · ${mb(row.size)}` : released}
        </Text>
      </Box>
      {row.url ? (
        <Box shrink={0}>
          <Button
            variant="ghost"
            size="sm"
            icon="download"
            label="Download"
            href={row.url}
            role="link"
          />
        </Box>
      ) : null}
    </Row>
  );
}

export interface ModuleHistoryProps {
  rows: VersionRow[];
}

/** The versions of the module that have been released, newest first: the latest
 *  ten, and every one of them on request. */
export function ModuleHistory({ rows }: Readonly<ModuleHistoryProps>) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) {
    return null;
  }
  return (
    <Column gap={12}>
      <Text variant="overline" color="accentText">
        Version history
      </Text>
      <Box bg="surface1" border="border" radius="xl" overflow="hidden">
        {(all ? rows : rows.slice(0, SHOWN)).map((row, at) => (
          <Column key={row.tag}>
            {at > 0 ? <Divider /> : null}
            <HistoryRow row={row} newest={at === 0} />
          </Column>
        ))}
      </Box>
      {!all && rows.length > SHOWN ? (
        <Button
          variant="ghost"
          size="sm"
          label={`Show all ${rows.length} versions`}
          onPress={() => setAll(true)}
        />
      ) : null}
    </Column>
  );
}
