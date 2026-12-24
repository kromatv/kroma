import { SettingsSection } from '@kromatv/app';
import type { PasskeyInfo } from '@kromatv/client/accounts';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Button, Icon, ListRow, Text } from '@kromatv/ui/kit';
import { NoteRow } from '#web/features/accounts/account/note-row.component';
import {
  useAddPasskey,
  useDeletePasskey,
  usePasskeys,
} from '#web/features/accounts/account/use-passkeys.hook';
import { passkeysSupported } from '#web/shared/lib/accounts/webauthn';

const logFailure = (reason: unknown) => console.error('passkey registration failed', reason);

interface PasskeyRowProps {
  passkey: PasskeyInfo;
  onRemoved: () => void;
}

function PasskeyRow({ passkey, onRemoved }: Readonly<PasskeyRowProps>) {
  const t = useT();
  const fmt = useFormat();
  const { busy, error, remove } = useDeletePasskey(passkey, onRemoved);
  return (
    <>
      <ListRow.Root>
        <ListRow.Label>{passkey.name}</ListRow.Label>
        <ListRow.Hint>
          {passkey.lastUsed ? fmt.elapsed(passkey.lastUsed) : t('account.passkeyNeverUsed')}
        </ListRow.Hint>
        <ListRow.Leading>
          <Box center w={38} h={38} radius="xs" border="border" bg="surface2">
            <Icon name="key" size={18} thickness={1.7} color="success" />
          </Box>
        </ListRow.Leading>
        <ListRow.Trailing>
          <Button variant="ghost" size="sm" onPress={() => void remove()} loading={busy}>
            <Text variant="meta" color="danger">
              {busy ? t('common.saving') : t('common.delete')}
            </Text>
          </Button>
        </ListRow.Trailing>
      </ListRow.Root>
      {error ? <NoteRow text={error} color="danger" /> : null}
    </>
  );
}

function AddKey({ busy, onPress }: Readonly<{ busy: boolean; onPress: () => void }>) {
  const t = useT();
  return (
    <Button
      variant="glass"
      size="sm"
      icon="plus"
      label={busy ? t('common.saving') : t('account.passkeyAdd')}
      onPress={onPress}
      loading={busy}
    />
  );
}

/** The account's passkeys, to add one or remove one. A browser holds none over
 * plain http, which is how most servers are reached on a LAN: the card then
 * says so in place of its button. */
export function PasskeysCard() {
  const t = useT();
  const supported = passkeysSupported();
  const { keys, refresh } = usePasskeys({ supported });
  const { busy, error, add } = useAddPasskey({ onAdded: refresh, onFailed: logFailure });
  return (
    <SettingsSection
      title={t('account.passkeys')}
      hint={t('account.passkeysDesc')}
      actions={supported ? <AddKey busy={busy} onPress={() => void add()} /> : null}
    >
      <ListRow.Group>
        {error ? <NoteRow text={error} color="danger" /> : null}
        {supported ? null : <NoteRow text={t('account.passkeysInsecure')} />}
        {supported && keys.length === 0 ? <NoteRow text={t('account.passkeysEmpty')} /> : null}
        {keys.map((passkey) => (
          <PasskeyRow key={passkey.id} passkey={passkey} onRemoved={() => void refresh()} />
        ))}
      </ListRow.Group>
    </SettingsSection>
  );
}
