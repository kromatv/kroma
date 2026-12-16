import type { Permission } from '@kromatv/client/accounts';
import type { NewPeople } from '@kromatv/client/sso';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Field, Text } from '@kromatv/ui/kit';
import { ChoiceBar } from '#admin/shared/console/choice-bar.component';
import { LibraryVisibility } from '#admin/shared/access/library-visibility.component';
import type { ProviderForm } from '#admin/shared/sign-in/sign-in-form';
import { TagsInput } from '#admin/features/sign-in/tags-input.component';
import { PermPicker } from '#admin/shared/access/users-permissions';

const NEW_PEOPLE: readonly NewPeople[] = ['invite', 'ask', 'create'];

const NEW_PEOPLE_LABEL: Readonly<Record<NewPeople, MessageKey>> = {
  invite: 'admin.signInNewInvite',
  ask: 'admin.signInNewAsk',
  create: 'admin.signInNewCreate',
};

const NEW_PEOPLE_HINT: Readonly<Record<NewPeople, MessageKey>> = {
  invite: 'admin.signInNewInviteHint',
  ask: 'admin.signInNewAskHint',
  create: 'admin.signInNewCreateHint',
};

interface AccessProps {
  provider: ProviderForm;
  set: (patch: Partial<ProviderForm>) => void;
}

function GroupsField({ provider: p, set }: Readonly<AccessProps>) {
  const t = useT();
  return (
    <Field.Root label={t('admin.signInRequiredGroups')} maxW={560} mb={16}>
      <TagsInput
        label={t('admin.signInRequiredGroups')}
        icon="users-group"
        value={p.requiredGroups}
        onValueChange={(requiredGroups) => set({ requiredGroups })}
        placeholder={
          p.requiredGroups.length > 0
            ? t('admin.signInRequiredGroupsAdd')
            : t('admin.signInRequiredGroupsPlaceholder')
        }
      />
      <Field.Hint>{t('admin.signInRequiredGroupsHint')}</Field.Hint>
    </Field.Root>
  );
}

function Grants({ provider: p, set }: Readonly<AccessProps>) {
  const toggle = (permission: Permission) =>
    set({
      permissions: p.permissions.includes(permission)
        ? p.permissions.filter((held) => held !== permission)
        : [...p.permissions, permission],
    });
  return (
    <Box gap={16} mb={16} maxW={560}>
      <PermPicker selected={new Set(p.permissions)} toggle={toggle} />
      <LibraryVisibility
        granted={p.libraries}
        onChange={(next) => set({ libraries: next === null ? null : [...next] })}
      />
    </Box>
  );
}

/** Who a provider lets in: the groups a person must be in, and what happens
 * to someone the server has never seen. */
export function AccessFields({ provider: p, set }: Readonly<AccessProps>) {
  const t = useT();
  return (
    <>
      <Text variant="overline" color="textDim" mb={12}>
        {t('admin.signInWhoGetsIn')}
      </Text>
      <GroupsField provider={p} set={set} />
      <Field.Root label={t('admin.signInNewPeople')} mb={16}>
        <ChoiceBar
          label={t('admin.signInNewPeople')}
          value={p.newPeople}
          options={NEW_PEOPLE}
          labels={NEW_PEOPLE_LABEL}
          onChange={(newPeople) => set({ newPeople })}
        />
        <Field.Hint>{t(NEW_PEOPLE_HINT[p.newPeople])}</Field.Hint>
      </Field.Root>
      {p.newPeople === 'create' ? <Grants provider={p} set={set} /> : null}
    </>
  );
}
