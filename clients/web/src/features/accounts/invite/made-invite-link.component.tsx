import { useT } from '@kromatv/ui';
import { Badge, InputGroup, Row, Text } from '@kromatv/ui/kit';
import { useCopied } from '#web/features/accounts/invite/use-copied.hook';
import { useExpiry } from '#web/features/accounts/invite/use-expiry.hook';
import type { MadeInvite } from '#web/features/accounts/invite/use-invite-form.hook';

/** The link of an invitation just made, to copy and hand over. */
export function MadeInviteLink({ link, expiresAt }: Readonly<MadeInvite>) {
  const t = useT();
  const { copied, copy } = useCopied();
  const expiry = useExpiry(expiresAt);
  return (
    <>
      <InputGroup.Root label={t('admin.inviteLink')}>
        <InputGroup.Input value={link} readOnly selectOnFocus />
        <InputGroup.Addon align="inline-end">
          <InputGroup.IconButton
            icon={copied ? 'check' : 'copy'}
            label={copied ? t('common.copied') : t('common.copy')}
            onPress={() => void copy(link)}
          />
        </InputGroup.Addon>
      </InputGroup.Root>
      <Row gap={10} align="center" wrap>
        <Badge tone="success">{expiry.on}</Badge>
      </Row>
      <Text variant="meta" color="textDim">
        {t('admin.inviteShareHint')}
      </Text>
    </>
  );
}
