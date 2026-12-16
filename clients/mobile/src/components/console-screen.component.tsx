import type { MessageKey } from '@kromatv/i18n';
import {
  activeTheme,
  BackButton,
  Box,
  color,
  styles,
  useStyleScope,
  useStyles,
} from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { type ComponentType, type ReactNode, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { ConsoleFailure } from '#mobile/components/console-failure.component';
import { Screen } from '#mobile/components/ui';
import { type ConsoleLayout, useConsoleLayout } from '#mobile/lib/console-layout';
import { useT } from '#mobile/lib/i18n';
import { goBack } from '#mobile/lib/nav';
import { spacing } from '#mobile/lib/theme';

/** Where a console screen stands, which is where its way back leads: the
 *  console's own index, a page its menu lists, or a page under one. */
export type ConsoleLevel = 'index' | 'page' | 'detail';

const BACK_TO = {
  index: 'nav.account',
  page: 'nav.server',
  detail: 'common.back',
} as const satisfies Record<ConsoleLevel, MessageKey>;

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

const besideMenu = (layout: ConsoleLayout, level: ConsoleLevel) =>
  layout === 'split' && level !== 'detail';

function ConsoleBar({ level }: Readonly<{ level: ConsoleLevel }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const router = useRouter();
  const beside = besideMenu(useConsoleLayout(), level);
  return (
    <Box style={s.bar}>
      {beside ? null : (
        <BackButton variant="ghost" text={t(BACK_TO[level])} onPress={() => goBack(router)} />
      )}
    </Box>
  );
}

/** A screen of the server console: a way back that says where it leads, left
 *  out where the menu stands beside the page, and a body that scrolls and
 *  reloads every panel on it when pulled down. */
export function ConsoleScreen({
  level = 'page',
  children,
}: Readonly<{ level?: ConsoleLevel; children: ReactNode }>) {
  const s = useStyles(sDefinition);
  const scope = useStyleScope();
  const pull = useConsolePull();
  const split = useConsoleLayout() === 'split';
  return (
    <Screen padded={false}>
      <ConsoleBar level={level} />
      <ScrollView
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
      </ScrollView>
    </Screen>
  );
}

const PAGE_WIDTH = 960;

const sDefinition = styles({
  bar: { row: true, align: 'center', minH: 44, px: { base: spacing.xs, md: spacing.sm } },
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
