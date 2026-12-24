import { SettingHint, useT } from '@kromatv/module-sdk';
import { useStatus } from './api.gen';
import { usePublicRoute } from './use-public-route.hook';

/** Which way videos go to an app away from home: the traffic of the licence, or straight. */
export function PlusWay() {
  const t = useT();
  const { direct } = useStatus();
  return direct ? <DirectWay /> : <SettingHint text={t('admin.plusMeterRelay')} />;
}

function DirectWay() {
  const t = useT();
  const route = usePublicRoute();
  if (!route) {
    return null;
  }
  const said = route.state === 'open' ? t('admin.plusMeterDirect') : t('admin.plusMeterWaiting');
  return <SettingHint text={said} />;
}
