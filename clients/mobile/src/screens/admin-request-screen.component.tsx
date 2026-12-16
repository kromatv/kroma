import { RequestDetailScreen } from '@kromatv/admin';
import { RequestId } from '@kromatv/client/requests';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ConsoleScreen } from '#mobile/components/console-screen.component';
import { routeParam } from '#mobile/lib/nav';

/** One request a member made, with what the server holds of its title. */
export default function AdminRequest() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = RequestId.safeParse(routeParam(params.id));
  if (!id.success) {
    return <Redirect href="/admin/monitoring" />;
  }
  return (
    <ConsoleScreen level="detail" parent="admin.requestsTitle">
      <RequestDetailScreen id={id.data} />
    </ConsoleScreen>
  );
}
