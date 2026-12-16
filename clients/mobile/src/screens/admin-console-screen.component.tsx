import { ConsoleMenu, DashboardScreen, SetupChecklist } from '@kromatv/admin';
import { Box } from '@kromatv/ui/kit';
import { useIsFocused } from 'expo-router';
import { ConsoleScreen } from '#mobile/components/console-screen.component';
import { ConsoleTitle } from '#mobile/components/console-title.component';
import { useConsoleLayout } from '#mobile/lib/console-layout';

function ShownDashboard() {
  return useIsFocused() ? <DashboardScreen notice={<SetupChecklist />} /> : null;
}

function ConsoleIndex() {
  if (useConsoleLayout() === 'split') {
    return <ShownDashboard />;
  }
  return (
    <Box gap={28}>
      <ConsoleTitle />
      <ConsoleMenu />
    </Box>
  );
}

/** The console's first screen: its menu on a phone, and its dashboard where
 *  the menu stands beside it. */
export default function AdminConsoleScreen() {
  return (
    <ConsoleScreen key={useConsoleLayout()} level="index">
      <ConsoleIndex />
    </ConsoleScreen>
  );
}
