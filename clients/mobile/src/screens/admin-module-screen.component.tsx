import { ModuleDetailScreen } from '@kromatv/admin';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ConsoleScreen } from '#mobile/components/console-screen.component';
import { routeParam } from '#mobile/lib/nav';

/** One module of the server, by the id its address names. */
export default function AdminModule() {
  const id = routeParam(useLocalSearchParams<{ id?: string }>().id);
  if (!id) {
    return <Redirect href="/admin/modules" />;
  }
  return (
    <ConsoleScreen level="detail" parent="admin.modulesTitle">
      <ModuleDetailScreen id={id} />
    </ConsoleScreen>
  );
}
