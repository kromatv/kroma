import { View } from 'react-native';

/** A router's link: it takes `to`, and draws an anchor. */
export function Anchor({ to, ...host }: Readonly<Record<string, unknown>>) {
  const link: object = { href: to };
  return <View {...host} {...link} />;
}
