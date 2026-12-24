import { SettingsSection } from '@kromatv/app';
import { Permission } from '@kromatv/client/accounts';
import { PERMISSIONS } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Button, ChoiceList, Field, Row, SegmentGroup, Text } from '@kromatv/ui/kit';
import { MadeInviteLink } from '#web/features/accounts/invite/made-invite-link.component';
import { EXPIRY_DAYS, useInviteForm } from '#web/features/accounts/invite/use-invite-form.hook';

const Permissions = Permission.array();

type Form = Readonly<{ form: ReturnType<typeof useInviteForm> }>;

function RightsField({ form }: Form) {
  const t = useT();
  return (
    <SettingsSection title={t('admin.permissions')}>
      <ChoiceList.Root
        mode="multiple"
        label={t('admin.permissions')}
        value={form.permissions}
        onValueChange={(next) => form.setPermissions(Permissions.parse(next))}
      >
        {PERMISSIONS.map((p) => (
          <ChoiceList.Item key={p.key} value={p.key}>
            <ChoiceList.Label>{t(p.labelKey)}</ChoiceList.Label>
            <ChoiceList.Hint>{t(p.hintKey)}</ChoiceList.Hint>
          </ChoiceList.Item>
        ))}
      </ChoiceList.Root>
    </SettingsSection>
  );
}

function ExpiryField({ form }: Form) {
  const t = useT();
  return (
    <Field.Root label={t('admin.inviteExpiry')}>
      <SegmentGroup.Root
        label={t('admin.inviteExpiry')}
        value={form.expiry}
        onValueChange={form.setExpiry}
      >
        {EXPIRY_DAYS.map((days) => (
          <SegmentGroup.Item key={days} value={days}>
            <SegmentGroup.Label>
              {t('admin.inviteExpiryDays', { count: Number(days) })}
            </SegmentGroup.Label>
          </SegmentGroup.Item>
        ))}
      </SegmentGroup.Root>
      <Field.Hint>{t('admin.inviteExpiryHint')}</Field.Hint>
    </Field.Root>
  );
}

function CreateRow({ form }: Form) {
  const t = useT();
  return (
    <Row gap={12} align="center" wrap>
      <Button
        icon="link"
        label={form.busy ? t('common.creating') : t('admin.createInviteLink')}
        loading={form.busy}
        disabled={form.permissions.length === 0}
        onPress={() => void form.create()}
      />
      {form.error ? (
        <Text variant="meta" color="danger">
          {form.error}
        </Text>
      ) : null}
    </Row>
  );
}

function MadeLink({ form }: Form) {
  const t = useT();
  if (!form.made) {
    return null;
  }
  return (
    <SettingsSection title={t('admin.inviteLink')}>
      <MadeInviteLink {...form.made} />
    </SettingsSection>
  );
}

/** Makes an invitation: what its account may do, how long it lasts, then the
 * link. `onMade` runs once the server has made one. */
export function InviteForm({ onMade }: Readonly<{ onMade: () => void }>) {
  const form = useInviteForm(onMade);
  return (
    <Box gap={24} minW={0}>
      <RightsField form={form} />
      <ExpiryField form={form} />
      <CreateRow form={form} />
      <MadeLink form={form} />
    </Box>
  );
}
