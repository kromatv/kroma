import { useT } from '@kromatv/ui';
import { Box, Field, Text } from '@kromatv/ui/kit';
import { useEnv } from '#tv/shared/providers/env';
import { UrlKeyboard } from '#tv/shared/ui';

interface DetailsStepProps {
  message: string;
  onMessage: (message: string) => void;
  onDone: () => void;
}

/** The step where the details of a report are typed: the on-screen keyboard
 * needs the whole screen, and most viewers have nothing to add. */
export function DetailsStep({ message, onMessage, onDone }: Readonly<DetailsStepProps>) {
  const t = useT();
  const { physicalKeyboard } = useEnv();
  const typed = { value: message, onValueChange: onMessage };
  return (
    <Box w="100%" maxW={720} gap={20}>
      <Text variant="headingTv">{t('report.message')}</Text>
      <Field.Root label={t('report.message')} hideLabel {...typed}>
        <Field.Input
          icon="message"
          placeholder={t('report.messagePlaceholder')}
          physicalKeyboard={physicalKeyboard}
          onSubmit={onDone}
        />
      </Field.Root>
      <UrlKeyboard {...typed} onSubmit={onDone} submitLabel={t('common.done')} />
    </Box>
  );
}
