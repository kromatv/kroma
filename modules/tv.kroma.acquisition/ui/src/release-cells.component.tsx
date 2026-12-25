// The three columns every release row carries, whatever the sweep that found it.
//
// The scored table and the free-text one differ in what they can say about a
// release -- one has a score and a target, the other only what the name parsed
// into -- but where it came from, how big it is and how many are seeding are the
// same three facts in the same three columns. They were written twice.

import { TABULAR, Table, useFormat, useT } from '@kromatv/module-sdk';
import { Focusable, Icon, Row, Text, Tooltip } from '@kromatv/ui/kit';
import { Linking } from 'react-native';
import { protocolLabel } from './protocol-label';

/** What a numeric cell shows when the indexer gave no number. */
export const BLANK = '-';

export function IndexerCell({
  indexerName,
  protocol,
  detailsUrl,
}: Readonly<{
  indexerName: string;
  protocol: string;
  /** The tracker's own page for this release, when it has one. */
  detailsUrl: string | null;
}>) {
  const t = useT();
  const hint = t('downloads.viewOnTracker');
  return (
    <Table.Cell>
      <Row gap={4}>
        <Text variant="meta" color="textDim" lines={1}>
          {`${indexerName} · ${protocolLabel(t, protocol)}`}
        </Text>
        {detailsUrl ? (
          <Tooltip label={hint}>
            <Focusable role="link" label={hint} onPress={() => void Linking.openURL(detailsUrl)}>
              <Icon name="external-link" size={11} thickness={2} color="textDim" />
            </Focusable>
          </Tooltip>
        ) : null}
      </Row>
    </Table.Cell>
  );
}

export function SizeCell({ sizeBytes }: Readonly<{ sizeBytes: number | null }>) {
  const fmt = useFormat();
  return (
    <Table.Cell>
      <Text variant="meta" color="textDim" style={TABULAR}>
        {sizeBytes != null ? fmt.bytes(sizeBytes) : BLANK}
      </Text>
    </Table.Cell>
  );
}

export function SeedersCell({ seeders }: Readonly<{ seeders: number | null }>) {
  return (
    <Table.Cell>
      <Text variant="meta" color="success" style={TABULAR}>
        {seeders ?? BLANK}
      </Text>
    </Table.Cell>
  );
}
