import { LibraryHubScreen, librarySearchOf } from '@kromatv/admin';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ConsoleScreen } from '#mobile/components/console-screen.component';

/** The library page, on the tab and view the link arrived with. */
export default function AdminMonitoring() {
  const params = useLocalSearchParams();
  const [search, setSearch] = useState(() => librarySearchOf(params));
  return (
    <ConsoleScreen>
      <LibraryHubScreen search={search} onSearch={setSearch} />
    </ConsoleScreen>
  );
}
