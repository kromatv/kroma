import { Table, type TableColumn, useT } from '@kromatv/module-sdk';
import { Box, EmptyState, Row, Text } from '@kromatv/ui/kit';
import { type IndexerAnswer, nothingAnswered } from './indexer-report';
import { parsedUnit } from './manual-release';
import { IndexerCell, SeedersCell, SizeCell } from './release-cells.component';
import type { ManualReleaseView, ManualSearchView } from './schemas';

const COLUMNS: TableColumn[] = [
  { min: 220 },
  { width: 150 },
  { width: 92 },
  { width: 84 },
  { width: 64 },
];

interface GrabActions {
  canGrab: boolean;
  busy: boolean;
  onGrab: (release: ManualReleaseView) => void;
}

function NothingFound({ indexers }: Readonly<{ indexers: readonly IndexerAnswer[] }>) {
  const t = useT();
  const unsearched = nothingAnswered(indexers);
  return (
    <Box py={20}>
      <EmptyState.Root icon={unsearched ? 'alert-triangle' : 'search'}>
        <EmptyState.Title>
          {t(unsearched ? 'requests.indexersAllFailed' : 'requests.noReleases')}
        </EmptyState.Title>
      </EmptyState.Root>
    </Box>
  );
}

function ParsedName({ release }: Readonly<{ release: ManualReleaseView }>) {
  const read = [
    { fact: parsedUnit(release), color: 'info' },
    { fact: release.resolution, color: 'textDim' },
    { fact: release.codec, color: 'hdr' },
  ] as const;
  return (
    <Table.Cell>
      <Text variant="meta" lines={1}>
        {release.title}
      </Text>
      <Row wrap gapX={10} mt={2}>
        {read.map(({ fact, color }) =>
          fact ? (
            <Text key={color} variant="meta" color={color}>
              {fact}
            </Text>
          ) : null,
        )}
      </Row>
    </Table.Cell>
  );
}

interface ManualRowProps extends GrabActions {
  release: ManualReleaseView;
}

function ManualRow({ release, canGrab, busy, onGrab }: Readonly<ManualRowProps>) {
  const t = useT();
  const grabbable = canGrab && Boolean(release.downloadUrl || release.detailsUrl);
  return (
    <Table.Row>
      <ParsedName release={release} />
      <IndexerCell
        indexerName={release.indexerName}
        protocol={release.protocol}
        detailsUrl={release.detailsUrl}
      />
      <SizeCell sizeBytes={release.sizeBytes} />
      <SeedersCell seeders={release.seeders} />
      <Table.Cell>
        {grabbable ? (
          <Table.Action
            tone="accent"
            icon="download"
            label={t('requests.grab')}
            disabled={busy}
            onPress={() => onGrab(release)}
          />
        ) : null}
      </Table.Cell>
    </Table.Row>
  );
}

/** What a free search found. There is no score, since nothing here had a target
 *  to be scored against: a row says what its name was read as, which is what
 *  the grab will import it as. */
export function ManualReleaseTable({
  found,
  ...actions
}: Readonly<GrabActions & { found: ManualSearchView }>) {
  const t = useT();
  if (found.releases.length === 0) {
    return <NothingFound indexers={found.indexers} />;
  }
  return (
    <Table.Root columns={COLUMNS}>
      <Table.Header>
        <Table.Column>{t('requests.colRelease')}</Table.Column>
        <Table.Column>{t('requests.colIndexer')}</Table.Column>
        <Table.Column>{t('requests.colSize')}</Table.Column>
        <Table.Column>{t('requests.colSeeders')}</Table.Column>
        <Table.Cell />
      </Table.Header>
      {found.releases.map((release) => (
        <ManualRow key={`${release.indexerId}-${release.guid}`} release={release} {...actions} />
      ))}
    </Table.Root>
  );
}
