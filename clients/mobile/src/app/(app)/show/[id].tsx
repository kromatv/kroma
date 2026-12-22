import { ShowId } from '@kromatv/client/media';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { routeParam } from '#mobile/lib/nav';
import { ShowScreen } from '#mobile/screens/show-screen.component';

export default function ShowRoute() {
  const id = routeParam(useLocalSearchParams<{ id?: string }>().id);
  return id ? <ShowScreen id={ShowId.parse(id)} /> : <Redirect href="/" />;
}
