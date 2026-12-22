import {
  Box,
  Button,
  Field,
  Icon,
  styles,
  Text,
  typeSpec as textRoles,
  useStyles,
} from '@kromatv/ui/kit';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import type { useProblemReport } from '#mobile/lib/problem-report.hook';
import { spacing, type } from '#mobile/lib/theme';
import { ProblemKinds } from './problem-kinds.component';

type ProblemFormProps = Readonly<{
  title: string | undefined;
  report: ReturnType<typeof useProblemReport>;
}>;

function ReportedTitle({ title }: Readonly<{ title: string }>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={s.titleRow}>
      <Icon name="flag" size={16} thickness={1.8} color="accentText" />
      <Text lines={1} style={s.title}>
        {title}
      </Text>
    </Box>
  );
}

function ProblemMessage({ report }: Readonly<Pick<ProblemFormProps, 'report'>>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Field.Root
      label={t('report.messagePlaceholder')}
      hideLabel
      value={report.message}
      onValueChange={report.setMessage}
      style={s.message}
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
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        {title ? <ReportedTitle title={title} /> : null}
        <Text style={s.group}>{t('report.category')}</Text>
        <ProblemKinds value={report.category} onValueChange={report.setCategory} />
        <Text style={s.group}>{t('report.message')}</Text>
        <ProblemMessage report={report} />
        {report.stage === 'failed' ? <Text style={s.error}>{t('report.failed')}</Text> : null}
        <Button
          label={t('report.submit')}
          onPress={() => void report.send()}
          loading={report.stage === 'sending'}
          disabled={!report.category}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const sDefinition = styles({
  body: { gap: spacing.sm, p: spacing.md, pb: spacing.xl * 2 },
  titleRow: { row: true, align: 'center', gap: 8, mb: spacing.xs },
  title: { ...type.caption, shrink: 1, color: 'text', fontWeight: '600' },
  group: { ...type.small, mt: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 },
  message: { minH: 96, pt: 12, textAlignVertical: 'top' },
  error: { color: 'danger', fontSize: textRoles.meta.size },
});
