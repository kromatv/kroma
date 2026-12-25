import { RequestDetailScreen } from '@kromatv/admin';
import { RequestId } from '@kromatv/client/requests';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ConsoleScreen } from '#mobile/components/console-screen.component';
import { useConsoleLayout } from '#mobile/lib/console-layout';
import { routeParam } from '#mobile/lib/nav';

/** One request a member made, with what the server holds of its title. The bar
 *  of a phone is too narrow for the name of a film. */
export default function AdminRequest() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = RequestId.safeParse(routeParam(params.id));
  const title = useConsoleLayout() === 'split' ? 'bar' : 'page';
  if (!id.success) {
    return <Redirect href="/admin/monitoring" />;
  }
  return (
    <ConsoleScreen title={title}>
      <RequestDetailScreen id={id.data} />
    </ConsoleScreen>
  );
}
