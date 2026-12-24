import { useT } from '@kromatv/ui';
import { Box, Button, ListRow, Text } from '@kromatv/ui/kit';
import { CategoryRows, GroupLabel, SubjectRow } from '#tv/features/reports/parts.component';
import type { Report } from '#tv/features/reports/use-report.hook';
import type { TvRoutes } from '#tv/shared/navigation/router';

interface ReportFormProps {
  subject: TvRoutes['report'];
  report: Report;
  onWrite: () => void;
}

/** What is affected, what kind of problem it is, and the button that sends it. */
export function ReportForm({ subject, report, onWrite }: Readonly<ReportFormProps>) {
  const { id, title, episodes = [] } = subject;
  const { draft, change } = report;
  return (
    <Box w="100%" maxW={720} gap={24}>
      <FormHeading title={title} />
      {episodes.length > 0 ? (
        <SubjectRow
          episodes={episodes}
          selectedId={draft.subjectId}
          wholeId={id}
          onSelect={(subjectId) => change({ subjectId })}
        />
      ) : null}
      <CategoryRows selected={draft.category} onSelect={(category) => change({ category })} />
      <DetailsRow message={draft.message} onWrite={onWrite} />
      <SendRow report={report} />
    </Box>
  );
}

function FormHeading({ title }: Readonly<{ title: string }>) {
  const t = useT();
  return (
    <Box gap={6}>
      <Text variant="headingTv">{t('report.title')}</Text>
      <Text lines={1} variant="labelTv" color="accentText">
        {title}
      </Text>
    </Box>
  );
}

function DetailsRow({ message, onWrite }: Readonly<{ message: string; onWrite: () => void }>) {
  const t = useT();
  return (
    <Box gap={12}>
      <GroupLabel text={t('report.message')} />
      <ListRow.Root icon="message" onPress={onWrite}>
        <ListRow.Label>{t('report.addMessage')}</ListRow.Label>
        <ListRow.Hint>{message.trim() || t('report.messageEmpty')}</ListRow.Hint>
      </ListRow.Root>
    </Box>
  );
}

function SendRow({ report }: Readonly<{ report: Report }>) {
  const t = useT();
  const { draft, state, error, submit } = report;
  return (
    <>
      {error ? (
        <Text variant="labelTv" color="danger">
          {error}
        </Text>
      ) : null}
      <Button
        size="tv"
        block
        icon="flag"
        disabled={!draft.category || state === 'busy'}
        label={t('report.submit')}
        onPress={submit}
      />
    </>
  );
}
