import {
  Box,
  Button,
  Keypad,
  OtpField,
  Spinner,
  Switch,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { PIN_LENGTH } from '#mobile/lib/profile-lock';
import { radius, spacing, type } from '#mobile/lib/theme';
import { ErrorBanner } from './ui';

export function LockCard({
  title,
  sub,
  children,
}: Readonly<{
  title: string;
  sub: string;
  children: React.ReactNode;
}>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      <Box style={s.card}>
        <Text style={s.sub}>{sub}</Text>
        {children}
      </Box>
    </Box>
  );
}

export function BioSwitchRow({
  label,
  value,
  disabled,
  onChange,
}: Readonly<{
  label: string;
  value: boolean;
  disabled: boolean;
  onChange(next: boolean): void;
}>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.bioRow}>
      <Text style={s.bioLabel}>{label}</Text>
      <Switch checked={value} disabled={disabled} onCheckedChange={onChange} />
    </Box>
  );
}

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
  section: { gap: spacing.xs },
  sectionTitle: { ...type.small, mb: 2, textTransform: 'uppercase', letterSpacing: 1 },
  card: { gap: spacing.md, p: spacing.md, bg: 'surface1', radius: radius.md, border: 'border' },
  sub: { ...type.caption },
  bioRow: { row: true, between: true, align: 'center', gap: spacing.md },
  bioLabel: { ...type.body, shrink: 1, fontWeight: '500' },
  wizard: { gap: spacing.lg, p: spacing.md, pt: spacing.xl },
  wizardSub: { ...type.body, textAlign: 'center', color: 'textMuted' },
});
