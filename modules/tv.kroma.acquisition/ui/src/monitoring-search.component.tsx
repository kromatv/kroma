import { type SlotProps, useAdminHost, useT } from '@kromatv/module-sdk';
import { Button, IconButton, Row } from '@kromatv/ui/kit';
import { useAcquisitionApi } from './api.hook';
import { monitoredName, monitoredScope, monitoredUnits } from './monitored-unit';
import { SearchResultsDialog } from './search-results-dialog.component';
import { useSearchDialog } from './use-search-dialog.hook';
import { useSearchNow } from './use-search-now.hook';

/** Nothing is fetched until one of the two searches is pressed: the library
 *  index renders one of these per row. */
export function MonitoringSearch({ compact, ...asked }: Readonly<SlotProps['monitoring.search']>) {
  const { kind, tmdbId } = asked;
  const { client } = useAdminHost();
  const acquisition = useAcquisitionApi();
  const searchNow = useSearchNow();
  const search = useSearchDialog(kind, tmdbId);
  const name = monitoredName(useT(), asked);
  const Actions = compact ? IconActions : LabelledActions;
  const improve = async () =>
    acquisition.searchNow(
      kind,
      tmdbId,
      await monitoredUnits(asked, client.monitoring.seasonLedger),
    );
  return (
    <Row wrap={!compact} gap={6} align="center" maxW="100%">
      <Actions
        name={name}
        improving={searchNow.busy}
        searching={search.busy}
        onImprove={() => searchNow.start(improve)}
        onSearch={() => search.open(monitoredScope(asked))}
      />
      {search.opened ? <SearchResultsDialog subject={name} {...search.results} /> : null}
    </Row>
  );
}

interface SearchActions {
  name: string;
  improving: boolean;
  searching: boolean;
  onImprove: () => void;
  onSearch: () => void;
}

function IconActions({ name, improving, searching, onImprove, onSearch }: Readonly<SearchActions>) {
  const t = useT();
  return (
    <>
      <IconButton
        control="sm"
        radius="sm"
        variant="ghost"
        icon="sparkles"
        label={t('acq.improveOf', { name })}
        disabled={improving}
        onPress={onImprove}
      />
      <IconButton
        control="sm"
        radius="sm"
        variant="ghost"
        icon="search"
        label={t('acq.manualSearchOf', { name })}
        disabled={searching}
        onPress={onSearch}
      />
    </>
  );
}

function LabelledActions({
  improving,
  searching,
  onImprove,
  onSearch,
}: Readonly<Omit<SearchActions, 'name'>>) {
  const t = useT();
  return (
    <>
      <Button
        size="sm"
        variant="glass"
        icon="sparkles"
        label={t('acq.improveNow')}
        loading={improving}
        onPress={onImprove}
      />
      <Button
        size="sm"
        variant="glass"
        icon="search"
        label={t('acq.manualSearch')}
        loading={searching}
        onPress={onSearch}
      />
    </>
  );
}
