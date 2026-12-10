import { useT } from '@kromatv/module-sdk';
import { PageHeader } from '@kromatv/ui/kit';
import {
  type Bridge,
  type Placed,
  type Rule,
  useAccount,
  useBridge,
  useList,
  useRules,
} from './api.gen';
import { AutomationSection } from './automation-section.component';
import { Heading, StepMark } from './heading.component';
import { HueSection } from './hue-section.component';
import { IntroBanner } from './intro-banner.component';
import { RoomsSection } from './rooms-section.component';
import { type Setup, setupOf } from './setup';
import { Televisions } from './televisions.component';

interface Home {
  bridge: Bridge | null;
  devices: readonly Placed[];
  rules: readonly Rule[];
  setup: Setup;
}

export default function LightsPage() {
  const t = useT();
  const { serverNetwork } = useAccount();
  const bridge = useBridge();
  const devices = useList();
  const rules = useRules();
  const home: Home = { bridge, devices, rules, setup: setupOf(bridge, devices, rules) };

  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('lights.title')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('lights.subtitle')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <IntroBanner setup={home.setup} />
      <Steps home={home} serverNetwork={serverNetwork} />
      <AutomationSection serverNetwork={serverNetwork} />
    </>
  );
}

function Steps({ home, serverNetwork }: Readonly<{ home: Home; serverNetwork: boolean }>) {
  const t = useT();
  const { setup } = home;

  return (
    <>
      <Heading
        mark={<StepMark step={1} done={setup.paired} />}
        title={t('lights.step.bridge')}
        hint={t('lights.step.bridgeHint')}
      />
      <HueSection bridge={home.bridge} serverNetwork={serverNetwork} />
      <Heading
        mark={<StepMark step={2} done={setup.placed} />}
        title={t('lights.step.rooms')}
        hint={t('lights.step.roomsHint')}
      />
      <Televisions devices={home.devices} />
      <Heading
        mark={<StepMark step={3} done={setup.dressed} />}
        title={t('lights.step.moments')}
        hint={t('lights.step.momentsHint')}
      />
      <RoomsSection bridge={home.bridge} devices={home.devices} rules={home.rules} />
    </>
  );
}
