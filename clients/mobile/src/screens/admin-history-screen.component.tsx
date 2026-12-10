import { HistoryScreen, validateHistorySearch } from '@kromatv/admin';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ConsoleScreen } from '#mobile/components/console-screen.component';

/** Every play on the server, narrowed by the filters the link arrived with. */
export default function AdminHistory() {
  const params = useLocalSearchParams();
  const [search, setSearch] = useState(() => validateHistorySearch(params));
  return (
    <ConsoleScreen>
      <HistoryScreen search={search} onSearchChange={setSearch} />
    </ConsoleScreen>
  );
}
