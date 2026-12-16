import type { MessageKey } from '@kromatv/i18n';
import { Denied, ModuleSlot, useCap, useSlotEntries } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, PageHeader } from '@kromatv/ui/kit';
import { useState } from 'react';
import { TabBar } from '#admin/shared/console/choice-bar.component';
import { LIBRARY_TABS, type LibrarySearch, type LibraryTab } from '#admin/app/library-search';
import type { LibraryState } from '#admin/shared/monitoring/monitoring-index-model';
import { LibraryTitles } from '#admin/features/monitoring/monitoring-list.component';
import { RequestsQueue } from '#admin/features/requests/requests-queue.component';
import { UpcomingList } from '#admin/features/requests/upcoming-list.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const LABEL: Readonly<Record<LibraryTab, MessageKey>> = {
  titles: 'monitoring.tab.titles',
  upgrades: 'monitoring.tab.upgrades',
  upcoming: 'monitoring.tab.upcoming',
  requests: 'monitoring.tab.requests',
};

const FIRST: LibrarySearch = { tab: 'titles', view: 'all' };

function useLibraryTabs(): LibraryTab[] {
  const library = useCap('library.manage');
  const requests = useCap('requests.manage');
  const upgrades = useSlotEntries('library.upgrades').length > 0;
  const allowed: Readonly<Record<LibraryTab, boolean>> = {
    titles: library,
    upgrades: library && upgrades,
    upcoming: library,
    requests,
  };
  return LIBRARY_TABS.filter((tab) => allowed[tab]);
}

interface TabProps {
  shown: LibraryTab;
  view: LibraryState;
  onView: (view: LibraryState) => void;
}

function LibraryTabBody({ shown, view, onView }: Readonly<TabProps>) {
  if (shown === 'titles') {
    return <LibraryTitles view={view} onView={onView} />;
  }
  if (shown === 'upgrades') {
    return (
      <ModuleSlot
        name="library.upgrades"
        fallback={<EmptyNote icon="puzzle" title="monitoring.upgradesOff" />}
      />
    );
  }
  return shown === 'upcoming' ? <UpcomingList /> : <RequestsQueue />;
}

interface LibraryHubProps {
  /** The tab and view shown, as the shell keeps them (the web's URL). Left
   *  out, the page keeps its own, starting on every title. */
  search?: LibrarySearch;
  onSearch?: (next: LibrarySearch) => void;
}

function useLibrarySearch({ search, onSearch }: LibraryHubProps) {
  const [own, setOwn] = useState(search ?? FIRST);
  const at = search ?? own;
  const go = (next: Partial<LibrarySearch>) => {
    setOwn({ ...at, ...next });
    onSearch?.({ ...at, ...next });
  };
  return { at, go };
}

/** The one page an admin manages the library from: every title, what is due,
 *  and what people asked for, each a tab of the same page. */
export function LibraryHubScreen(props: Readonly<LibraryHubProps>) {
  const t = useT();
  const { at, go } = useLibrarySearch(props);
  const tabs = useLibraryTabs();
  const shown = tabs.find((tab) => tab === at.tab) ?? tabs[0];
  if (!shown) {
    return <Denied />;
  }
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('monitoring.title')}</PageHeader.Title>
      </PageHeader.Root>
      <Box mt={20} mb={20} align="flex-start">
        <TabBar
          label={t('monitoring.title')}
          value={shown}
          options={tabs}
          labels={LABEL}
          onChange={(tab) => go({ tab })}
        />
      </Box>
      <LibraryTabBody shown={shown} view={at.view} onView={(view) => go({ view })} />
    </>
  );
}
