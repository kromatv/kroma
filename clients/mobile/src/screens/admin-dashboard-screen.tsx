import { DashboardScreen, SetupChecklist } from '@kromatv/admin';
import { consoleScreen } from '#mobile/components/console-screen.component';

function AppDashboard() {
  return <DashboardScreen notice={<SetupChecklist />} />;
}

export default consoleScreen(AppDashboard);
