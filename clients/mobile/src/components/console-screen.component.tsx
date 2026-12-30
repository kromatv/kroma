import { activeTheme, color, styles, useStyleScope } from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import type { ComponentType, ReactNode } from 'react';
import { RefreshControl } from 'react-native';
import { FailureBoundary } from '#mobile/components/failure-boundary.component';
import { TitledPage, type TitledPageProps } from '#mobile/components/titled-page.component';
import { Trouble } from '#mobile/components/trouble.component';
import { useConsoleLayout } from '#mobile/lib/console-layout';
import { usePull } from '#mobile/lib/pull.hook';
import { spacing } from '#mobile/lib/theme';

interface ConsoleScreenProps extends Partial<Pick<TitledPageProps, 'title'>> {
  children: ReactNode;
}

/** A screen of the server console: a body that scrolls and reloads every panel
 *  on it when pulled down. Its `title` stands in the bar on a phone and in the
 *  page beside the menu, which leaves the bar nothing else to hold. A screen
 *  under another says where, since its bar holds the way back on both. */
export function ConsoleScreen({ children, title }: Readonly<ConsoleScreenProps>) {
  const scope = useStyleScope();
  const queries = useQueryClient();
  const pull = usePull(() => queries.refetchQueries({ queryKey: ['admin'], type: 'active' }));
  const split = useConsoleLayout() === 'split';
  return (
    <TitledPage
      title={title ?? (split ? 'page' : 'bar')}
      contentContainerStyle={[s.body, split ? s.beside : null]}
      refreshControl={
        <RefreshControl {...pull} tintColor={color('textMuted', activeTheme(scope.theme))} />
      }
    >
      <FailureBoundary as={Trouble}>{children}</FailureBoundary>
    </TitledPage>
  );
}

const PAGE_WIDTH = 960;

const s = styles({
  body: {
    w: '100%',
    maxW: PAGE_WIDTH,
    self: 'center',
    px: spacing.md,
    pt: spacing.xs,
    pb: spacing.xl,
  },
  beside: { px: spacing.lg, '@lg': { px: spacing.xl } },
});

/** A console page as a screen of its own. */
export function consoleScreen(Page: ComponentType): ComponentType {
  return function ConsolePageScreen() {
    return (
      <ConsoleScreen>
        <Page />
      </ConsoleScreen>
    );
  };
}
