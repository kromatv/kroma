import { type PageBar, PageBarContext } from '@kromatv/ui/kit';
import { Stack } from 'expo-router';
import { type ReactNode, use, useMemo, useState } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';
import { Screen } from '#mobile/components/ui';
import { useBarItems } from '#mobile/lib/bar-items.hook';
import { barOptions } from '#mobile/lib/bar-options';
import { useUnderBar } from '#mobile/lib/bar-room.hook';
import { ScrolledContext } from '#mobile/lib/scrolled-context';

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
  const scrollY = use(ScrolledContext);
  const fade = at === 'page' && scrollY ? { scrollY, after: TITLE_FOOT } : undefined;

  return (
    <Screen padded={false} scrolls>
      <Stack.Screen options={barOptions({ title, fade, items })} />
      <ScrollView {...useUnderBar()} {...scroller}>
        <PageBarContext value={bar}>{children}</PageBarContext>
      </ScrollView>
    </Screen>
  );
}
