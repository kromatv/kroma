import { type DiscoveredTv, type GrantResult, HANDOFF_CHECK_LENGTH } from '@kromatv/core';
import { useCheckPrompt } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { Box, Button, OtpField, REGEXP_ONLY_DIGITS_AND_CHARS, Text } from '@kromatv/ui/kit';

interface CheckPromptProps {
  device: DiscoveredTv;
  onGrant: (device: DiscoveredTv, check: string) => Promise<GrantResult>;
  onCancel: () => void;
}

/** Asks for the code a television prints on its own screen, for a television
 *  the server could not place beside this device. */
export function CheckPrompt({ device, onGrant, onCancel }: Readonly<CheckPromptProps>) {
  const t = useT();
  const { code, setCode, busy, refused, submit } = useCheckPrompt({ device, onGrant });
  const asked = t('handoff.checkPrompt', { name: device.name });

  return (
    <Box align="center" gap={16} py={24}>
      <Text variant="cardTitle" textAlign="center">
        {asked}
      </Text>
      <OtpField.Root
        maxLength={HANDOFF_CHECK_LENGTH}
        value={code}
        onValueChange={setCode}
        onComplete={(value) => void submit(value)}
        pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
        physicalKeyboard
        autoFocus
        disabled={busy}
        invalid={refused !== null}
        label={asked}
      />
      <Text variant="meta" color={refused ? 'danger' : 'textMuted'} textAlign="center">
        {refused ? t(`handoff.${refused}`) : t('handoff.checkHint')}
      </Text>
      <Button variant="ghost" size="sm" label={t('common.cancel')} onPress={onCancel} />
    </Box>
  );
}
