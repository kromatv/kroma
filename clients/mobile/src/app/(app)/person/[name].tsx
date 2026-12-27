import { Redirect, useLocalSearchParams } from 'expo-router';
import { routeParam } from '#mobile/lib/nav';
import { PersonScreen } from '#mobile/screens/person-screen.component';

export default function PersonRoute() {
  const name = routeParam(useLocalSearchParams<{ name?: string }>().name);
  return name ? <PersonScreen name={name} /> : <Redirect href="/" />;
}
