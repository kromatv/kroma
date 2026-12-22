import { ItemId } from '@kromatv/client/media';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { routeParam } from '#mobile/lib/nav';
import { ItemScreen } from '#mobile/screens/item-screen.component';

export default function ItemRoute() {
  const id = routeParam(useLocalSearchParams<{ id?: string }>().id);
  return id ? <ItemScreen id={ItemId.parse(id)} /> : <Redirect href="/" />;
}
