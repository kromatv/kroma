import { Box, Button, Keypad, OtpField, Spinner, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { PIN_LENGTH } from '#mobile/lib/profile-lock';
import { spacing, type } from '#mobile/lib/theme';
import { ErrorBanner } from './ui';

interface PinPadProps {
  pin: string;
  busy: boolean;
  onChange(next: string): void;
}

function PinPad({ pin, busy, onChange }: Readonly<PinPadProps>) {
  return (
    <>
      {/* The kit's own pad, like <ConnectDevice>: it taps back, it cannot be
          cropped by a system keyboard, and iOS puts no AutoFill chip over it. */}
      <OtpField.Root
        self="center"
        maxLength={PIN_LENGTH}
        value={pin}
        onValueChange={onChange}
        mask
        disabled={busy}
      />
      <Box self="center">
        <Keypad
          size="compact"
          autoFocus={false}
          disabled={busy}
          onDigit={(digit) => onChange(pin + digit)}
          onDelete={() => onChange(pin.slice(0, -1))}
        />
      </Box>
    </>
  );
}

interface PinWizardProps extends PinPadProps {
  subtitle: string;
  error: string | null;
  onCancel(): void;
}

/** One masked PIN entry step; the parent advances on the last digit. */
export function PinWizard({ subtitle, error, onCancel, ...pad }: Readonly<PinWizardProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box style={s.wizard}>
      <Text style={s.wizardSub}>{subtitle}</Text>
      <PinPad {...pad} />
      {pad.busy ? (
        <Box self="center">
          <Spinner size={24} color="textMuted" />
        </Box>
      ) : null}
      <ErrorBanner message={error} />
      <Button variant="glass" label={t('common.cancel')} onPress={onCancel} />
    </Box>
  );
}

const sDefinition = styles({
  wizard: { gap: spacing.lg, p: spacing.md, pt: spacing.xl },
  wizardSub: { ...type.body, textAlign: 'center', color: 'textMuted' },
});
