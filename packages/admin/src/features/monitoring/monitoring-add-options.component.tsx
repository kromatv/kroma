import type { MinAvailability, MonitorPreset } from '@kromatv/client/monitoring';
import { useT } from '@kromatv/ui';
import { SettingLine } from '@kromatv/module-sdk';
import { Disclosure, Divider, Surface, Switch } from '@kromatv/ui/kit';
import {
  AvailabilitySelect,
  PresetSelect,
  SpecialsSwitch,
} from '#admin/features/monitoring/monitoring-options';

export interface AddSettings {
  preset: MonitorPreset;
  monitorSpecials: boolean;
  minAvailability: MinAvailability;
  searchNow: boolean;
}

interface OptionsProps {
  settings: AddSettings;
  onChange: (next: AddSettings) => void;
}

interface KindProps extends OptionsProps {
  shows: boolean;
  films: boolean;
}

function setterOf({ settings, onChange }: OptionsProps) {
  return <K extends keyof AddSettings>(key: K) =>
    (value: AddSettings[K]) =>
      onChange({ ...settings, [key]: value });
}

function KindOptions({ shows, films, ...options }: Readonly<KindProps>) {
  const t = useT();
  const { settings } = options;
  const set = setterOf(options);
  return (
    <>
      {shows ? (
        <>
          <SettingLine label={t('monitoring.preset')}>
            <PresetSelect value={settings.preset} onChange={set('preset')} variant="plain" />
          </SettingLine>
          <Divider spacing={0} />
          <SpecialsSwitch checked={settings.monitorSpecials} onChange={set('monitorSpecials')} />
          <Divider spacing={0} />
        </>
      ) : null}
      {films ? (
        <>
          <SettingLine label={t('monitoring.minAvailability')}>
            <AvailabilitySelect
              value={settings.minAvailability}
              onChange={set('minAvailability')}
            />
          </SettingLine>
          <Divider spacing={0} />
        </>
      ) : null}
    </>
  );
}

export function AddOptions(props: Readonly<KindProps>) {
  const t = useT();
  const { settings, onChange } = props;
  return (
    <Disclosure.Root>
      <Disclosure.Trigger>{t('monitoring.addOptions')}</Disclosure.Trigger>
      <Disclosure.Panel>
        <Surface pad="none" radius="xl" border="border" overflow="hidden">
          <KindOptions {...props} />
          <SettingLine label={t('monitoring.searchNow')}>
            <Switch
              checked={settings.searchNow}
              onCheckedChange={(searchNow) => onChange({ ...settings, searchNow })}
              label={t('monitoring.searchNow')}
            />
          </SettingLine>
        </Surface>
      </Disclosure.Panel>
    </Disclosure.Root>
  );
}
