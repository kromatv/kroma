import { Table, useT } from '@kromatv/module-sdk';
import { Badge, Box, Menu, Row, Text } from '@kromatv/ui/kit';
import { allowedQualities } from './profile-draft';
import { RowMenuTrigger } from './row-menu-trigger.component';
import type { QualityProfile } from './rules-schemas';
import { useQualityLabel } from './use-quality-label.hook';

export interface ProfileActions {
  busy: boolean;
  onEdit: (profile: QualityProfile) => void;
  onDuplicate: (profile: QualityProfile) => void;
  onMakeDefault: (profile: QualityProfile) => void;
  onRemove: (profile: QualityProfile) => void;
}

interface ShownProfile {
  profile: QualityProfile;
  isDefault: boolean;
}

export function ProfileRow({
  profile,
  isDefault,
  ...actions
}: Readonly<ShownProfile & ProfileActions>) {
  const label = useQualityLabel();
  return (
    <Table.Row onPress={() => actions.onEdit(profile)}>
      <Table.Cell>
        <ProfileName profile={profile} isDefault={isDefault} />
      </Table.Cell>
      <Table.Cell>
        <Text variant="meta" color="textDim" lines={1}>
          {label(profile.cutoff)}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <ProfileMenu profile={profile} isDefault={isDefault} {...actions} />
      </Table.Cell>
    </Table.Row>
  );
}

function ProfileName({ profile, isDefault }: Readonly<ShownProfile>) {
  const t = useT();
  const count = t('acq.allowedCount', { count: allowedQualities(profile).length });
  return (
    <Box minW={0}>
      <Row wrap gapX={10} gapY={4} align="center">
        <Text variant="meta" lines={1}>
          {profile.name}
        </Text>
        {isDefault ? <Badge tone="neutral">{t('acq.profileDefault')}</Badge> : null}
      </Row>
      <Text variant="meta" color="textDim">
        {profile.upgradesAllowed ? count : `${count} · ${t('acq.upgradesOffShort')}`}
      </Text>
    </Box>
  );
}

function ProfileMenu({ profile, isDefault, busy, ...on }: Readonly<ShownProfile & ProfileActions>) {
  const t = useT();
  const label = t('acq.profileActionsOf', { name: profile.name });
  const remove = () => on.onRemove(profile);
  return (
    <Menu.Root label={label} align="end">
      <RowMenuTrigger label={label} />
      <Menu.Item icon="edit" onSelect={() => on.onEdit(profile)}>
        {t('acq.profileEdit')}
      </Menu.Item>
      <Menu.Item icon="copy" onSelect={() => on.onDuplicate(profile)}>
        {t('acq.profileDuplicate')}
      </Menu.Item>
      {isDefault ? null : (
        <>
          <Menu.Item icon="star" disabled={busy} onSelect={() => on.onMakeDefault(profile)}>
            {t('acq.profileMakeDefault')}
          </Menu.Item>
          <Menu.Separator />
          <Menu.Item icon="trash" tone="danger" disabled={busy} onSelect={remove}>
            {t('common.delete')}
          </Menu.Item>
        </>
      )}
    </Menu.Root>
  );
}
