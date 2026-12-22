import { Box, Keypad, OtpField, styles, useStyles } from '@kromatv/ui/kit';
import { CODE_LENGTH, useDeviceCode } from '#mobile/components/connect/device-code.hook';
import { Viewfinder } from '#mobile/components/connect/viewfinder.component';
import { ErrorBanner } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';

/** Connects a television by the QR it shows, or by the four digits under it.
 *  The pad is the kit's: the system keyboard draws an AutoFill chip over a
 *  number field that no prop removes. Only the viewfinder gives, so the pad's
 *  last row is on screen on the shortest phone. */
export function ScanCode({ onConnected }: Readonly<{ onConnected: () => void }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { code, state, enter, scan } = useDeviceCode(onConnected);
  const busy = state === 'busy';
  const refused = state === 'error';

  return (
    <Box style={s.scan}>
      <Viewfinder onCode={scan} />
      <OtpField.Root
        maxLength={CODE_LENGTH}
        value={code}
        onValueChange={enter}
        invalid={refused}
        disabled={busy}
      />
      <ErrorBanner message={refused ? t('connect.invalidCode') : null} />
      <Keypad
        size="compact"
        autoFocus={false}
        disabled={busy}
        onDigit={(digit) => enter(code + digit)}
        onDelete={() => enter(code.slice(0, -1))}
      />
    </Box>
  );
}

const sDefinition = styles({
  scan: { flex: true, align: 'center', gap: spacing.md, pt: spacing.sm, pb: spacing.sm },
});
