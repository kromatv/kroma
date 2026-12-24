import type { StoredSession } from '@kromatv/client/accounts';
import { type ActivateResult, useT } from '@kromatv/ui';
import { Box, Spinner as BusyRing, Button, OtpField, Row, Text, useShake } from '@kromatv/ui/kit';
import { Animated } from 'react-native';
import { usePinCheck } from '#web/features/accounts/use-pin-check.hook';
import { UserAvatar } from '#web/shared/ui/accounts/user-avatar.component';

type PinCheckState = ReturnType<typeof usePinCheck>;

interface PinEntryProps {
  account: StoredSession;
  onBack: () => void;
  onSubmit: (pin: string) => Promise<ActivateResult>;
  onExpired: () => void;
}

function PinStatus({
  busy,
  error,
  cooldown,
}: Readonly<Pick<PinCheckState, 'busy' | 'error' | 'cooldown'>>) {
  const t = useT();
  if (busy) {
    return (
      <>
        <BusyRing size={16} thickness={2} />
        <Text variant="meta" color="textMuted">
          {t('pin.verifying')}
        </Text>
      </>
    );
  }
  if (!error) {
    return null;
  }
  return (
    <Text variant="meta" color="danger">
      {cooldown > 0 ? t('pin.lockedRetry', { seconds: cooldown }) : error}
    </Text>
  );
}

function LockedProfile({ user }: Readonly<Pick<StoredSession, 'user'>>) {
  const t = useT();
  return (
    <>
      <UserAvatar name={user.username} avatarUrl={user.avatarUrl} seed={user.id} size={96} />
      <Text variant="h2">{user.username}</Text>
      <Text variant="meta" color="textMuted">
        {t('pin.verifySubtitle')}
      </Text>
    </>
  );
}

function PinField({ entry }: Readonly<{ entry: PinCheckState }>) {
  const t = useT();
  const shake = useShake(entry.refusals);
  return (
    <Animated.View style={shake}>
      <OtpField.Root
        maxLength={4}
        value={entry.pin}
        onValueChange={entry.type}
        onComplete={(value) => void entry.submit(value)}
        mask
        physicalKeyboard
        autoFocus
        disabled={entry.locked}
        label={t('account.currentPin')}
      />
    </Animated.View>
  );
}

export function PinEntry({ account, onBack, onSubmit, onExpired }: Readonly<PinEntryProps>) {
  const t = useT();
  const entry = usePinCheck({ check: onSubmit, onExpired });
  return (
    <Box w="100%" maxW={360} align="center" gap={24}>
      <LockedProfile user={account.user} />
      <PinField entry={entry} />
      <Row h={20} gap={8}>
        <PinStatus busy={entry.busy} error={entry.error} cooldown={entry.cooldown} />
      </Row>
      <Button
        variant="ghost"
        size="sm"
        icon="chevron-left"
        label={t('common.back')}
        onPress={onBack}
      />
    </Box>
  );
}
