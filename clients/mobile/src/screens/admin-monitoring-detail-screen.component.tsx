import { MonitoringDetailScreen, monitoringTitleOf } from '@kromatv/admin';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ConsoleScreen } from '#mobile/components/console-screen.component';

/** One followed title, named by its kind and TMDB id. */
export default function AdminMonitoringDetail() {
  const title = monitoringTitleOf(useLocalSearchParams());
  if (!title) {
    return <Redirect href="/admin/monitoring" />;
  }
  return (
    <ConsoleScreen level="detail" parent="monitoring.title">
      <MonitoringDetailScreen {...title} />
    </ConsoleScreen>
  );
}
