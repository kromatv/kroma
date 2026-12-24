import { type PageBar, PageBarContext } from '@kromatv/ui/kit';
import { Stack } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import type { ScrollViewProps } from 'react-native';
import Animated, { useAnimatedReaction } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { titleOnScroll } from '#mobile/components/title-on-scroll';
import { Screen } from '#mobile/components/ui';
import { useBarFade } from '#mobile/lib/bar-fade.hook';
import { barItemOptions } from '#mobile/lib/bar-item-options';
import { useBarItems } from '#mobile/lib/bar-items.hook';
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

/** A page that scrolls under a bar named by the kit `PageHeader` it opens on.
 *  A bar that holds the title holds the page's own controls too. */
export function TitledPage({ children, title: at, ...scroller }: Readonly<TitledPageProps>) {
  const [title, setTitle] = useState('');
  const { hold, items } = useBarItems();
  const bar = useMemo(() => ({ name: setTitle, title: at, hold }), [at, hold]);
  const room = useBarRoom();
  const { fade, onScroll } = useBarFade(TITLE_FOOT - room.bar);

  const [late, setLate] = useState(false);
  useAnimatedReaction(
    () => fade.scrollY.get() > fade.after,
    (past, before) => {
      if (past !== before) {
        scheduleOnRN(setLate, past);
      }
    },
  );
  const lateTitle = { title: late ? title : '' };

  return (
    <Screen padded={false} scrolls>
      <Stack.Screen
        options={{
          ...((at as string) === 'late' ? lateTitle : at === 'bar' ? { title } : titleOnScroll(title, fade)),
          ...barItemOptions(items),
        }}
      />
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
