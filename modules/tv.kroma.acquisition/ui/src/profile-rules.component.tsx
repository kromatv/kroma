import { useT } from '@kromatv/module-sdk';
import { Box, ListRow, NumberField, Switch } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ProfileTerms } from './profile-terms.component';
import { KNOWN_PROTOCOLS, protocolLabel } from './protocol-label';
import type { QualityProfile } from './rules-schemas';
import { Segments } from './segments.component';

const NUMBER_W = 128;
const ANY_PROTOCOL = 'any';
const PROTOCOLS = [ANY_PROTOCOL, ...KNOWN_PROTOCOLS];

interface ProfileEdit {
  profile: QualityProfile;
  onChange: (next: QualityProfile) => void;
}

export function ProfileRules({ profile, onChange }: Readonly<ProfileEdit>) {
  const t = useT();
  const edit = { profile, onChange };
  return (
    <Box gap={20}>
      <ListRow.Group size="sm">
        <SwitchRule
          field="upgradesAllowed"
          label={t('acq.upgradesAllowed')}
          hint={t('acq.upgradesAllowedHint')}
          {...edit}
        />
        <SeedersRule {...edit} />
        <ProtocolRule {...edit} />
        <SwitchRule
          field="addBeside"
          label={t('acq.addBeside')}
          hint={t('acq.addBesideHint')}
          {...edit}
        />
      </ListRow.Group>
      <ProfileTerms {...edit} />
    </Box>
  );
}

interface RuleText {
  label: string;
  hint: string;
}

function Rule({ label, hint, children }: Readonly<RuleText & { children: ReactNode }>) {
  return (
    <ListRow.Root size="sm" ground="surface" chevron={false}>
      <ListRow.Label>{label}</ListRow.Label>
      <ListRow.Hint>{hint}</ListRow.Hint>
      <ListRow.Trailing>{children}</ListRow.Trailing>
    </ListRow.Root>
  );
}

function SwitchRule({
  field,
  profile,
  onChange,
  ...text
}: Readonly<ProfileEdit & RuleText & { field: 'upgradesAllowed' | 'addBeside' }>) {
  return (
    <Rule {...text}>
      <Switch
        label={text.label}
        checked={profile[field]}
        onCheckedChange={(next) => onChange({ ...profile, [field]: next })}
      />
    </Rule>
  );
}

function SeedersRule({ profile, onChange }: Readonly<ProfileEdit>) {
  const t = useT();
  return (
    <Rule label={t('acq.minSeeders')} hint={t('acq.minSeedersHint')}>
      <Box w={NUMBER_W}>
        <NumberField
          size="sm"
          label={t('acq.minSeeders')}
          min={0}
          value={profile.minSeeders}
          onValueChange={(minSeeders) => onChange({ ...profile, minSeeders })}
        />
      </Box>
    </Rule>
  );
}

function ProtocolRule({ profile, onChange }: Readonly<ProfileEdit>) {
  const t = useT();
  return (
    <Rule label={t('acq.preferredProtocol')} hint={t('acq.preferredProtocolHint')}>
      <Segments
        label={t('acq.preferredProtocol')}
        options={PROTOCOLS}
        value={profile.preferredProtocol || ANY_PROTOCOL}
        labelOf={(one) => (one === ANY_PROTOCOL ? t('acq.protocolAny') : protocolLabel(t, one))}
        size="sm"
        onPick={(next) =>
          onChange({ ...profile, preferredProtocol: next === ANY_PROTOCOL ? '' : next })
        }
      />
    </Rule>
  );
}
