import { PageTitleContext } from '@kromatv/ui/kit';
import { Stack } from 'expo-router';
import { type ReactNode, useState } from 'react';
import type { ScrollViewProps } from 'react-native';
import Animated from 'react-native-reanimated';
import { titleOnScroll } from '#mobile/components/fading-bar.component';
import { Screen } from '#mobile/components/ui';
import { useBarFade } from '#mobile/lib/bar-fade.hook';
import { useBarRoom, useUnderBar } from '#mobile/lib/bar-room.hook';

const TITLE_FOOT = 48;

export interface TitledPageProps extends Pick<
  ScrollViewProps,
  'contentContainerStyle' | 'refreshControl'
> {
  children: ReactNode;
}

/** A page that scrolls and opens on a title of its own, a kit `PageHeader`:
 *  the bar over it takes that title over once it has scrolled away. */
export function TitledPage({ children, ...scroller }: Readonly<TitledPageProps>) {
  const [title, setTitle] = useState('');
  const room = useBarRoom();
  const { fade, onScroll } = useBarFade(TITLE_FOOT - room.bar);

  return (
    <Screen padded={false} scrolls>
      <Stack.Screen options={titleOnScroll(title, fade)} />
      <Animated.ScrollView
        {...useUnderBar()}
        {...scroller}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <PageTitleContext value={setTitle}>{children}</PageTitleContext>
      </Animated.ScrollView>
    </Screen>
  );
}
