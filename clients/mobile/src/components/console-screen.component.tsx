import { activeTheme, color, styles, useStyleScope, useStyles } from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import { type ComponentType, type ReactNode, useState } from 'react';
import { RefreshControl } from 'react-native';
import { ConsoleFailure } from '#mobile/components/console-failure.component';
import { TitledPage, type TitledPageProps } from '#mobile/components/titled-page.component';
import { useConsoleLayout } from '#mobile/lib/console-layout';
import { spacing } from '#mobile/lib/theme';

function useConsolePull() {
  const queries = useQueryClient();
  const [busy, setBusy] = useState(false);
  const reload = () => {
    setBusy(true);
    void queries
      .refetchQueries({ queryKey: ['admin'], type: 'active' })
      .finally(() => setBusy(false));
  };
  return { busy, reload };
}

interface ConsoleScreenProps extends Partial<Pick<TitledPageProps, 'title'>> {
  children: ReactNode;
}

/** A screen of the server console: a body that scrolls and reloads every panel
 *  on it when pulled down. On a phone its `title` stands in the bar, unless the
 *  screen keeps it in the `page`, as one about a single thing does, whose name
 *  can be long. Beside the menu it always stands in the page. */
export function ConsoleScreen({ children, title = 'bar' }: Readonly<ConsoleScreenProps>) {
  const s = useStyles(sDefinition);
  const scope = useStyleScope();
  const pull = useConsolePull();
  const split = useConsoleLayout() === 'split';
  return (
    <TitledPage
      title={split ? 'page' : title}
      contentContainerStyle={[s.body, split ? s.beside : null]}
      refreshControl={
        <RefreshControl
          refreshing={pull.busy}
          onRefresh={pull.reload}
          tintColor={color('textMuted', activeTheme(scope.theme))}
        />
      }
    >
      <ConsoleFailure>{children}</ConsoleFailure>
    </TitledPage>
  );
}

const PAGE_WIDTH = 960;

const sDefinition = styles({
  body: {
    w: '100%',
    maxW: PAGE_WIDTH,
    self: 'center',
    px: spacing.md,
    pt: spacing.xs,
    pb: spacing.xl,
  },
  beside: { px: { base: spacing.lg, lg: spacing.xl } },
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
