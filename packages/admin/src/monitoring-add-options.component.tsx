import type { MinAvailability, MonitorPreset } from '@kromatv/client/monitoring';
import { useT } from '@kromatv/ui';
import { Disclosure, Divider, Surface, Switch } from '@kromatv/ui/kit';
import {
  AvailabilitySelect,
  PresetSelect,
  SettingRow,
  SpecialsSwitch,
} from '#admin/monitoring-options';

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
          <SettingRow label={t('monitoring.preset')} block>
            <PresetSelect value={settings.preset} onChange={set('preset')} />
          </SettingRow>
          <Divider spacing={0} />
          <SpecialsSwitch checked={settings.monitorSpecials} onChange={set('monitorSpecials')} />
          <Divider spacing={0} />
        </>
      ) : null}
      {films ? (
        <>
          <SettingRow label={t('monitoring.minAvailability')} block>
            <AvailabilitySelect
              value={settings.minAvailability}
              onChange={set('minAvailability')}
            />
          </SettingRow>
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
          <SettingRow label={t('monitoring.searchNow')}>
            <Switch
              checked={settings.searchNow}
              onCheckedChange={(searchNow) => onChange({ ...settings, searchNow })}
              label={t('monitoring.searchNow')}
            />
          </SettingRow>
        </Surface>
      </Disclosure.Panel>
    </Disclosure.Root>
  );
}
