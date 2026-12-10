import { activeTheme, color, styles, useStyleScope, useStyles } from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import { type ComponentType, type ReactNode, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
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

/** A screen of the server console: its header, and a body that scrolls and
 *  reloads every panel on it when pulled down. */
export function ConsoleScreen({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const scope = useStyleScope();
  const pull = useConsolePull();
  return (
    <Screen padded={false}>
      <PageHeader title={t('nav.server')} />
      <ScrollView
        contentContainerStyle={s.body}
        refreshControl={
          <RefreshControl
            refreshing={pull.busy}
            onRefresh={pull.reload}
            tintColor={color('textMuted', activeTheme(scope.theme))}
          />
        }
      >
        {children}
      </ScrollView>
    </Screen>
  );
}

const sDefinition = styles({
  body: { p: spacing.md, pb: spacing.xl, ...boxed(contentWidth.reading) },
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
