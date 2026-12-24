import { ActionRow, Box, Button, Field, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SettingsSection } from '#mobile/components/settings/settings-section.component';
import { ErrorBanner } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import type { useProblemReport } from '#mobile/lib/problem-report.hook';
import { spacing } from '#mobile/lib/theme';
import { useUnderBar } from '#mobile/lib/bar-room.hook';
import { ProblemKinds } from './problem-kinds.component';

type ProblemFormProps = Readonly<{
  title: string | undefined;
  report: ReturnType<typeof useProblemReport>;
}>;

function ReportedTitle({ title }: Readonly<{ title: string }>) {
  return (
    <Box row align="center" gap={8}>
      <Icon name="flag" size={16} thickness={1.8} color="accentText" />
      <Text variant="label" lines={2}>
        {title}
      </Text>
    </Box>
  );
}

function ProblemMessage({ report }: Readonly<Pick<ProblemFormProps, 'report'>>) {
  const t = useT();
  return (
    <Field.Root
      label={t('report.message')}
      value={report.message}
      onValueChange={report.setMessage}
    >
      <Field.Textarea placeholder={t('report.messagePlaceholder')} rows={4} />
    </Field.Root>
  );
}

/** What the viewer fills in to report a problem on `title`: its kind, a few
 *  words, and the button that sends them, saying so when that failed. */
export function ProblemForm({ title, report }: ProblemFormProps) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView
        {...useUnderBar()}
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
      >
        {title ? <ReportedTitle title={title} /> : null}
        <SettingsSection title={t('report.category')}>
          <ProblemKinds value={report.category} onValueChange={report.setCategory} />
        </SettingsSection>
        <ProblemMessage report={report} />
        <ErrorBanner message={report.stage === 'failed' ? t('report.failed') : null} />
        <ActionRow>
          <Button
            label={t('report.submit')}
            onPress={() => void report.send()}
            loading={report.stage === 'sending'}
            disabled={!report.category}
          />
        </ActionRow>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const sDefinition = styles({
  body: { gap: 28, p: spacing.md, pb: spacing.xl * 2, ...boxed(contentWidth.grouped) },
});
