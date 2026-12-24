import { useT } from '@kromatv/ui';
import { Box, Button, Dialog, IconWell, OtpField, Progress, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ForgottenPinDialog } from '#web/features/accounts/account/forgotten-pin-dialog.component';
import { PIN_ASK, PIN_TITLE, type PinTask } from '#web/features/accounts/account/pin-task';
import { usePinSteps } from '#web/features/accounts/account/use-pin-steps.hook';

const DIGITS = 4;

type PinSteps = ReturnType<typeof usePinSteps>;

interface PinDialogProps {
  task: PinTask;
  onClose: () => void;
}

interface StepsProps {
  steps: PinSteps;
}

function CodeField({ steps }: Readonly<StepsProps>) {
  const t = useT();
  const { step, attempt, busy, error, enter } = steps;
  const ask = PIN_ASK[step];
  return (
    <>
      <Box center gap={6}>
        <Text variant="cardTitle" textAlign="center">
          {t(ask.title)}
        </Text>
        <Text variant="meta" color="textMuted" textAlign="center" maxW={320}>
          {t(ask.hint)}
        </Text>
      </Box>
      <OtpField.Root
        key={`${step}:${attempt}`}
        maxLength={DIGITS}
        mask
        autoFocus
        physicalKeyboard
        disabled={busy}
        invalid={error !== null}
        onComplete={enter}
        label={t(ask.title)}
      />
    </>
  );
}

function StepCount({ steps: { at, total } }: Readonly<StepsProps>) {
  const t = useT();
  return (
    <Box center gap={8}>
      <Box w={120}>
        <Progress
          value={(at + 1) / total}
          color="accent"
          trackColor="tint/10"
          thickness={4}
          rounded
        />
      </Box>
      <Text variant="meta" color="textDim">
        {t('account.pinStepOf', { step: at + 1, total })}
      </Text>
    </Box>
  );
}

function StepNews({ steps }: Readonly<StepsProps>) {
  return (
    <Box center gap={10} minH={44}>
      {steps.error ? (
        <Text variant="meta" color="danger" textAlign="center">
          {steps.error}
        </Text>
      ) : null}
      {steps.total > 1 ? <StepCount steps={steps} /> : null}
    </Box>
  );
}

function WaysOut({
  steps: { step, busy },
  onCancel,
  onForgot,
}: Readonly<StepsProps & { onCancel: () => void; onForgot: () => void }>) {
  const t = useT();
  return (
    <Box row wrap center gap={8}>
      <Button
        variant="ghost"
        size="sm"
        label={t('common.cancel')}
        onPress={onCancel}
        disabled={busy}
      />
      {step === 'current' ? (
        <Button
          variant="ghost"
          size="sm"
          label={t('account.pinForgot')}
          onPress={onForgot}
          disabled={busy}
        />
      ) : null}
    </Box>
  );
}

/** Sets, changes or removes the profile PIN one code at a time. A step moves on
 * by itself when its last digit lands, so nothing here needs an OK button. */
export function PinDialog({ task, onClose }: Readonly<PinDialogProps>) {
  const t = useT();
  const steps = usePinSteps(task, onClose);
  const [forgot, setForgot] = useState(false);
  if (forgot) {
    return <ForgottenPinDialog onClose={onClose} />;
  }
  return (
    <Dialog.Root
      open
      title={t(PIN_TITLE[task])}
      width="sm"
      onClose={steps.busy ? () => {} : onClose}
    >
      <Box center gap={18} py={8}>
        <IconWell name="lock" size="tv" tone="accent" />
        <CodeField steps={steps} />
        <StepNews steps={steps} />
        <WaysOut steps={steps} onCancel={onClose} onForgot={() => setForgot(true)} />
      </Box>
    </Dialog.Root>
  );
}
