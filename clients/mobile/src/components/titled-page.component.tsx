import { type PageBar, PageBarContext } from '@kromatv/ui/kit';
import { Stack } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import type { ScrollViewProps } from 'react-native';
import Animated from 'react-native-reanimated';
import { titleOnScroll } from '#mobile/components/title-on-scroll';
import { Screen } from '#mobile/components/ui';
import { useBarFade } from '#mobile/lib/bar-fade.hook';
import { useBarRoom, useUnderBar } from '#mobile/lib/bar-room.hook';

const TITLE_FOOT = 48;

export interface TitledPageProps extends Pick<
  ScrollViewProps,
  'contentContainerStyle' | 'refreshControl'
> {
  children: ReactNode;
  /** Where the title of the page's `PageHeader` stands: in the `bar` over the
   *  page, or in the `page`, and the bar takes it over once it has scrolled
   *  away. */
  title: PageBar['title'];
}

/** A page that scrolls under a bar named by the kit `PageHeader` it opens on. */
export function TitledPage({ children, title: at, ...scroller }: Readonly<TitledPageProps>) {
  const [title, setTitle] = useState('');
  const bar = useMemo(() => ({ name: setTitle, title: at }), [at]);
  const room = useBarRoom();
  const { fade, onScroll } = useBarFade(TITLE_FOOT - room.bar);

  return (
    <Screen padded={false} scrolls>
      <Stack.Screen options={at === 'bar' ? { title } : titleOnScroll(title, fade)} />
      <Animated.ScrollView
        {...useUnderBar()}
        {...scroller}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <PageBarContext value={bar}>{children}</PageBarContext>
      </Animated.ScrollView>
    </Screen>
  );
}
