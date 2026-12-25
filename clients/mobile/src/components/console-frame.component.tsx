import { Box, BreakpointScope, Divider, styles } from '@kromatv/ui/kit';
import { type ReactNode, useMemo } from 'react';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConsoleSidebar } from '#mobile/components/console-sidebar.component';
import { CONSOLE_SIDEBAR, useConsoleLayout } from '#mobile/lib/console-layout';
import { NavBesideContext } from '#mobile/lib/layout';

function MenuBeside({ serverUrl }: Readonly<{ serverUrl: string }>) {
  if (useConsoleLayout() === 'stack') {
    return null;
  }
  return (
    <>
      <ConsoleSidebar serverUrl={serverUrl} />
      <Divider vertical />
    </>
  );
}

function usePane() {
  const insets = useSafeAreaInsets();
  const layout = useConsoleLayout();
  return useMemo(
    () =>
      layout === 'split'
        ? { beside: CONSOLE_SIDEBAR, insets: { ...insets, left: 0 } }
        : { beside: 0, insets },
    [layout, insets],
  );
}

/** The console's menu beside its pages where the window is regular, the pages
 *  alone on a phone. They stay mounted when the window goes from one to the other. */
export function ConsoleFrame({
  serverUrl,
  children,
}: Readonly<{ serverUrl: string; children: ReactNode }>) {
  const pane = usePane();
  return (
    <Box style={s.frame}>
      <MenuBeside serverUrl={serverUrl} />
      <NavBesideContext value={pane.beside}>
        <SafeAreaInsetsContext value={pane.insets}>
          <BreakpointScope style={s.detail}>{children}</BreakpointScope>
        </SafeAreaInsetsContext>
      </NavBesideContext>
    </Box>
  );
}

const s = styles({
  frame: { flex: 1, row: true },
  detail: { flex: 1, minW: 0 },
});
