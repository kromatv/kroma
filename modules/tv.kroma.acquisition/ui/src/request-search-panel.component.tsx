import { type SlotProps, useT } from '@kromatv/module-sdk';
import { Box, Button, Row, SegmentGroup, Surface, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { CoverageBar } from './coverage-bar.component';
import { RequestCatalog } from './request-catalog.component';
import { RequestFreeSearch } from './request-free-search.component';
import { SearchResultsDialog } from './search-results-dialog.component';
import { useCoverageEdit } from './use-coverage-edit.hook';
import { type SearchRunner, useReleaseSearch } from './use-release-search.hook';
import { useRequestCatalog } from './use-request-catalog.hook';

type SearchMode = 'catalog' | 'free';

interface PanelHeaderProps {
  mode: SearchMode;
  onMode: (next: SearchMode) => void;
  onEditCoverage: (() => void) | null;
}

function ModeSwitch({ mode, onMode }: Readonly<Omit<PanelHeaderProps, 'onEditCoverage'>>) {
  const t = useT();
  return (
    <SegmentGroup.Root value={mode} onValueChange={onMode} label={t('requests.searchMode')}>
      <SegmentGroup.Item value="catalog">
        <SegmentGroup.Label>{t('requests.modeCatalog')}</SegmentGroup.Label>
      </SegmentGroup.Item>
      <SegmentGroup.Item value="free">
        <SegmentGroup.Label>{t('requests.modeFree')}</SegmentGroup.Label>
      </SegmentGroup.Item>
    </SegmentGroup.Root>
  );
}

function PanelHeader({ mode, onMode, onEditCoverage }: Readonly<PanelHeaderProps>) {
  const t = useT();
  return (
    <Row wrap between gap={12} align="flex-start">
      <Box flex minW={160}>
        <Text variant="title" accessibilityRole="header">
          {t('requests.acquisition')}
        </Text>
      </Box>
      <Row wrap gap={10} align="center" shrink={0}>
        {onEditCoverage ? (
          <Button
            variant="ghost"
            size="sm"
            icon="edit"
            label={t('requests.editCoverage')}
            onPress={onEditCoverage}
          />
        ) : null}
        <ModeSwitch mode={mode} onMode={onMode} />
      </Row>
    </Row>
  );
}

type PanelProps = SlotProps['requests.detail'];

function AcquisitionCard({
  requestId,
  kind,
  title,
  canGrab,
  search,
}: Readonly<PanelProps & { search: SearchRunner }>) {
  const [mode, setMode] = useState<SearchMode>('catalog');
  const catalog = useRequestCatalog(requestId);
  const coverage = useCoverageEdit(catalog);
  const editCoverage = kind === 'show' ? coverage.start : null;
  return (
    <Surface elevated radius="xl" pad="lg">
      <Box gap={14}>
        <PanelHeader mode={mode} onMode={setMode} onEditCoverage={editCoverage} />
        {mode === 'free' ? (
          <RequestFreeSearch title={title} kind={kind} season={catalog.season} canGrab={canGrab} />
        ) : (
          <RequestCatalog kind={kind} catalog={catalog} coverage={coverage} search={search} />
        )}
        <CoverageBar coverage={coverage} />
      </Box>
    </Surface>
  );
}

/** What this module fills `requests.detail` with: the requested title's own
 *  catalogue on one side of a switch, a free search on the other, and the last
 *  search's answer in a dialog over both. */
export function RequestSearchPanel(props: Readonly<PanelProps>) {
  const search = useReleaseSearch(props.requestId);
  return (
    <Box gap={16}>
      <AcquisitionCard {...props} search={search} />
      <SearchResultsDialog
        subject={props.title}
        state={search.state}
        canGrab={props.canGrab}
        onGrab={search.grab}
        onClose={search.reset}
      />
    </Box>
  );
}
