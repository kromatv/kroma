import { useT } from '@kromatv/ui';
import { Box, type FocusHandle, Keypad, PinField, Spinner, Text } from '@kromatv/ui/kit';
import { useEffect, useRef } from 'react';
import { useEnv } from '#tv/shared/providers/env';
import { type PinAttempt, type PinAttemptHost, usePinAttempt } from './use-pin-attempt.hook';

const PIN_LENGTH = 4;

interface PinEntryProps extends PinAttemptHost {
  label: string;
}

/** The PIN field, its status line and the remote's keypad. The fourth digit submits; a
 * key `onSubmit` returns is shown as the error, and anything it throws but a lockout as `wrongKey`. */
export function PinEntry({ label, ...host }: Readonly<PinEntryProps>) {
  const { physicalKeyboard } = useEnv();
  const attempt = usePinAttempt(host);
  return (
    <Box align="center">
      <Box key={attempt.refusals} mt={32}>
        <PinField
          maxLength={PIN_LENGTH}
          value={attempt.digits}
          onValueChange={(next) => attempt.edit(() => next)}
          onComplete={(pin) => void attempt.submit(pin)}
          disabled={attempt.busy}
          label={label}
          physicalKeyboard={physicalKeyboard}
        />
      </Box>
      <Box row align="center" gap={10} h={36}>
        {attempt.busy ? <Verifying /> : <Refusal {...attempt} />}
      </Box>
      <PinPad onEdit={attempt.edit} />
    </Box>
  );
}

function PinPad({ onEdit }: Readonly<{ onEdit: PinAttempt['edit'] }>) {
  const pad = useRef<FocusHandle>(null);
  useEffect(() => {
    pad.current?.focus();
  }, []);
  return (
    <Box mt={8}>
      <Keypad
        focusHandle={pad}
        onDigit={(d) => onEdit((typed) => (typed.length < PIN_LENGTH ? typed + d : typed))}
        onDelete={() => onEdit((typed) => typed.slice(0, -1))}
      />
    </Box>
  );
}

function Verifying() {
  const t = useT();
  return (
    <>
      <Spinner size={24} thickness={2.5} />
      <Text variant="labelTv" color="textDim">
        {t('pin.verifying')}
      </Text>
    </>
  );
}

function Refusal({ error, waitSeconds }: Readonly<Pick<PinAttempt, 'error' | 'waitSeconds'>>) {
  const t = useT();
  if (!error) {
    return null;
  }
  return (
    <Text variant="labelTv" color="danger">
      {waitSeconds > 0 ? t('pin.lockedRetry', { seconds: waitSeconds }) : t(error)}
    </Text>
  );
}
