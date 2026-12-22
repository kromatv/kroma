import buildInfo from 'virtual:build-info';
import { GateSettings } from '#web/features/accounts/login/gate-settings.component';

export function LoginSettings() {
  return <GateSettings info={buildInfo} />;
}
