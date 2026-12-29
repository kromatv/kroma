import type { FlagAudience, FlagRow } from '@kromatv/client/flags';
import { SettingLine } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Select } from '@kromatv/ui/kit';
import { audienceOf, CHOOSE, peopleOf } from '#admin/features/feature-flags/feature-audience';

interface FeatureLineProps {
  feature: FlagRow;
  disabled: boolean;
  onAudience: (audience: FlagAudience) => void;
  onChoosePeople: () => void;
}

function entriesOf(audience: FlagAudience, t: ReturnType<typeof useT>) {
  const people = {
    value: 'accounts',
    label: t('admin.featurePeople', { count: peopleOf(audience).length }),
  };
  return [
    { value: 'everyone', label: t('admin.featureEveryone') },
    { value: 'admins', label: t('admin.featureAdmins') },
    ...(audience.to === 'accounts' ? [people] : []),
    { value: CHOOSE, label: t('admin.featureChoosePeople') },
    { value: 'nobody', label: t('admin.featureOff') },
  ];
}

/** One feature: what it does, and a menu of who has it. */
export function FeatureLine(props: Readonly<FeatureLineProps>) {
  const { feature, disabled, onAudience, onChoosePeople } = props;
  const t = useT();
  const pick = (entry: string) => {
    const audience = audienceOf(entry);
    if (audience) {
      onAudience(audience);
    } else {
      onChoosePeople();
    }
  };
  return (
    <SettingLine label={feature.name} hint={feature.hint}>
      <Select.Root
        label={feature.name}
        value={feature.audience.to}
        disabled={disabled}
        onValueChange={pick}
      >
        <Select.Trigger variant="plain" />
        {entriesOf(feature.audience, t).map(({ value, label }) => (
          <Select.Item key={value} value={value} label={label} />
        ))}
      </Select.Root>
    </SettingLine>
  );
}
