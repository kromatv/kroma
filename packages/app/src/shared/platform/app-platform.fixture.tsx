import { View, type ViewProps, type ViewStyle } from 'react-native';
import type { AppPlatform, PageGuttersProps, TitleTarget } from './app-platform';

function AnchorLink({ type, id, ...host }: TitleTarget & ViewProps) {
  const anchor = { href: `/${type}/${id}` };
  return <View {...host} {...anchor} />;
}

const NO_GUTTERS: ViewStyle = {};

function PaddedPage({ children }: PageGuttersProps) {
  return children(NO_GUTTERS);
}

export function testPlatform(over: Partial<AppPlatform> = {}): AppPlatform {
  return {
    imageUrl: (path) => path,
    client: null,
    TitleLink: AnchorLink,
    openTitle: () => undefined,
    PageGutters: PaddedPage,
    ...over,
  };
}
