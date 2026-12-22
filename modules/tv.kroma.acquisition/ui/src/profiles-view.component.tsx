import { Table, type TableColumn, useT } from '@kromatv/module-sdk';
import { Box, Button, Row } from '@kromatv/ui/kit';
import { Notice } from './notice.component';
import { ProfileEditor } from './profile-editor.component';
import { type ProfileActions, ProfileRow } from './profile-row.component';
import type { RulesView } from './rules-schemas';
import { useProfileChanges } from './use-profile-changes.hook';
import { useProfileEditing } from './use-profile-editing.hook';

const COLUMNS: TableColumn[] = [{ min: 200 }, { width: 150 }, { width: 64 }];

export function ProfilesView({
  rules,
  onSaved,
}: Readonly<{ rules: RulesView; onSaved: () => Promise<void> }>) {
  const t = useT();
  const changes = useProfileChanges(onSaved);
  const { editing, create, edit, duplicate, close } = useProfileEditing(rules);
  return (
    <Box gap={16}>
      <Row justify="flex-end">
        <Button size="sm" icon="plus" label={t('acq.profileNewTitle')} onPress={create} />
      </Row>
      <Notice tone="danger" text={changes.error} />
      <ProfileTable
        rules={rules}
        busy={changes.busy}
        onEdit={edit}
        onDuplicate={duplicate}
        onMakeDefault={(profile) => void changes.makeDefault(profile)}
        onRemove={(profile) => void changes.remove(profile)}
      />
      {editing ? (
        <ProfileEditor {...editing} formats={rules.formats} onClose={close} onSaved={onSaved} />
      ) : null}
    </Box>
  );
}

function ProfileTable({ rules, ...actions }: Readonly<ProfileActions & { rules: RulesView }>) {
  const t = useT();
  return (
    <Table.Root columns={COLUMNS} label={t('acq.tabProfiles')}>
      <Table.Header>
        <Table.Column>{t('acq.colProfile')}</Table.Column>
        <Table.Column>{t('acq.cutoff')}</Table.Column>
        <Table.Cell />
      </Table.Header>
      {rules.profiles.map((profile) => (
        <ProfileRow
          key={profile.id}
          profile={profile}
          isDefault={profile.id === rules.defaultProfile}
          {...actions}
        />
      ))}
    </Table.Root>
  );
}
