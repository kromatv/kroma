import type { SignInButton } from '@kromatv/client/accounts';
import type { IdentityInfo } from '@kromatv/client/sso';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Button, IconWell, ListRow, ProviderMark, Text } from '@kromatv/ui/kit';
import { NoteRow } from '#web/features/accounts/account/note-row.component';
import { PrefRow } from '#web/features/accounts/account/ui';
import { useIdentities, useUnlink } from '#web/features/accounts/account/use-identities.hook';
import { imageUrl } from '#web/shared/lib/connection/api';

interface IdentityRowProps {
  identity: IdentityInfo;
  onOutcome: (error: string | null) => void;
}

function IdentityRow({ identity, onOutcome }: Readonly<IdentityRowProps>) {
  const t = useT();
  const fmt = useFormat();
  const { removing, unlink } = useUnlink(onOutcome);
  const used = identity.lastUsed ? fmt.elapsed(identity.lastUsed) : t('account.identityNeverUsed');
  return (
    <ListRow.Root>
      <ListRow.Label>{identity.provider}</ListRow.Label>
      <ListRow.Hint>{`${identity.name} · ${used}`}</ListRow.Hint>
      <ListRow.Leading>
        <IconWell name="link" size="sm" tone="success" />
      </ListRow.Leading>
      <ListRow.Trailing>
        <Button variant="ghost" size="sm" onPress={() => void unlink(identity)} loading={removing}>
          <Text variant="meta" color="danger">
            {removing ? t('common.saving') : t('account.identityUnlink')}
          </Text>
        </Button>
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

interface ProviderRowProps {
  provider: SignInButton;
  busy: boolean;
  onLink: () => void;
}

function ProviderRow({ provider, busy, onLink }: Readonly<ProviderRowProps>) {
  const t = useT();
  return (
    <ListRow.Root>
      <ListRow.Label>{provider.label}</ListRow.Label>
      <ListRow.Hint>{t('account.identityNotLinked')}</ListRow.Hint>
      <ListRow.Leading>
        <Box center w={38} h={38}>
          <ProviderMark icon={provider.icon} src={imageUrl(provider.image)} size={26} />
        </Box>
      </ListRow.Leading>
      <ListRow.Trailing>
        <Button
          size="sm"
          icon="link"
          label={t('account.identityLink')}
          onPress={onLink}
          loading={busy}
        />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** The providers this account signs in through, and the ones it could. Drawn
 * only on a server that has a provider, or for an account that still holds an
 * identity from one it no longer has. */
export function IdentitiesCard() {
  const t = useT();
  const { linked, free, error, setError, linking, link } = useIdentities();
  if (linked.length === 0 && free.length === 0) {
    return null;
  }
  return (
    <ListRow.Group size="md">
      <PrefRow
        icon="id"
        label={t('account.identities')}
        desc={t('account.identitiesDesc')}
        control={null}
      />
      {error ? <NoteRow text={error} color="danger" /> : null}
      {linked.map((identity) => (
        <IdentityRow key={identity.id} identity={identity} onOutcome={setError} />
      ))}
      {free.map((provider) => (
        <ProviderRow
          key={provider.id}
          provider={provider}
          busy={linking === provider.id}
          onLink={() => void link(provider)}
        />
      ))}
    </ListRow.Group>
  );
}
