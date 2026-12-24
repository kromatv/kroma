import { type PageBar, PageBarContext } from '@kromatv/ui/kit';
import { Stack } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';
import { Screen } from '#mobile/components/ui';
import { barItemOptions } from '#mobile/lib/bar-item-options';
import { useBarItems } from '#mobile/lib/bar-items.hook';
import { useBarRoom, useUnderBar } from '#mobile/lib/bar-room.hook';
import { useLateTitle } from '#mobile/lib/late-title.hook';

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
  const late = useLateTitle(title, TITLE_FOOT - room.bar);

  return (
    <Screen padded={false} scrolls>
      <Stack.Screen
        options={{ ...(at === 'bar' ? { title } : late.options), ...barItemOptions(items) }}
      />
      <ScrollView
        {...useUnderBar()}
        {...scroller}
        onScroll={at === 'bar' ? undefined : late.onScroll}
        scrollEventThrottle={16}
      >
        <PageBarContext value={bar}>{children}</PageBarContext>
      </ScrollView>
    </Screen>
  );
}
