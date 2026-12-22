import { useT } from '@kromatv/ui';
import {
  activeTheme,
  Box,
  Callout,
  color,
  Dialog,
  Field,
  Focusable,
  sv,
  Text,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { createCallable } from 'react-call';
import {
  CATEGORIES,
  type CategoryChoice,
} from '#web/features/catalog/detail/report/report-categories';
import { ReportHeading } from '#web/features/catalog/detail/report/report-heading.component';
import { ReportSent } from '#web/features/catalog/detail/report/report-sent.component';
import {
  type ReportDraft,
  type ReportSubject,
  useReport,
} from '#web/features/catalog/detail/report/use-report.hook';

const categoryRow = sv({
  base: {
    row: true,
    align: 'flex-start',
    gap: 12,
    radius: 'xl',
    px: 14,
    py: 12,
    border: 'white/8',
    bg: 'surface1',
    _hover: { bg: 'surface2' },
  },
  variants: {
    on: {
      true: { border: 'accent/45', bg: 'accent/12', _hover: { bg: 'accent/12' } },
      false: {},
    },
  },
  defaults: { on: false },
});

type Choice = Readonly<{ choice: CategoryChoice; on: boolean }>;

function CategoryFace({ choice, on }: Choice) {
  const scope = useStyleScope();
  useThemeVersion();
  const t = useT();
  return (
    <>
      <Box mt={2} shrink={0}>
        <choice.Icon
          size={19}
          stroke={1.9}
          color={color(on ? 'accent' : 'white/45', activeTheme(scope.theme))}
        />
      </Box>
      <Box minW={0}>
        <Text variant="label" color="white">
          {t(choice.labelKey)}
        </Text>
        <Text variant="meta" color="white/45" mt={2}>
          {t(choice.hintKey)}
        </Text>
      </Box>
    </>
  );
}

function CategoryRow({ choice, on, onPick }: Choice & Readonly<{ onPick: () => void }>) {
  const t = useT();
  return (
    <Focusable
      sv={categoryRow}
      vars={{ on }}
      role="radio"
      checked={on}
      label={t(choice.labelKey)}
      onPress={onPick}
    >
      <CategoryFace choice={choice} on={on} />
    </Focusable>
  );
}

function Categories({ draft }: Readonly<{ draft: ReportDraft }>) {
  const t = useT();
  return (
    <Box>
      <Text variant="overline" color="white/40" mb={10}>
        {t('report.category')}
      </Text>
      <Box gap={8}>
        {CATEGORIES.map((choice) => (
          <CategoryRow
            key={choice.key}
            choice={choice}
            on={choice.key === draft.category}
            onPick={() => draft.setCategory(choice.key)}
          />
        ))}
      </Box>
    </Box>
  );
}

function ReportForm({ draft }: Readonly<{ draft: ReportDraft }>) {
  const t = useT();
  return (
    <>
      <Categories draft={draft} />
      <Box>
        <Text variant="overline" color="white/40" mb={8}>
          {t('report.message')}
        </Text>
        <Field.Root label={t('report.message')} hideLabel>
          <Field.Textarea
            rows={3}
            value={draft.message}
            onValueChange={draft.setMessage}
            placeholder={t('report.messagePlaceholder')}
          />
        </Field.Root>
      </Box>
      {draft.error ? (
        <Callout.Root tone="danger">
          <Callout.Title>{draft.error}</Callout.Title>
        </Callout.Root>
      ) : null}
    </>
  );
}

function ReportActions({ draft, onClose }: Readonly<{ draft: ReportDraft; onClose: () => void }>) {
  const t = useT();
  if (draft.phase === 'sent') {
    return <Dialog.Actions onCancel={onClose} cancelLabel={t('common.close')} />;
  }
  return (
    <Dialog.Actions
      onCancel={onClose}
      cancelLabel={t('common.cancel')}
      onConfirm={draft.send}
      confirmLabel={t('report.submit')}
      busy={draft.phase === 'sending'}
    />
  );
}

/** Asks what is wrong with a film, a show or an episode and files the report.
 * `await ReportDialog.call(...)` resolves when it is closed, sent or not. */
export const ReportDialog = createCallable<ReportSubject & { subjectTitle: string }>(
  ({ call, subjectTitle, ...subject }) => {
    const draft = useReport(subject);
    const close = () => call.end();
    return (
      <Dialog.Root open title={subjectTitle} width="md" onClose={close}>
        <Dialog.Header>
          <ReportHeading title={subjectTitle} onClose={close} />
        </Dialog.Header>
        <Dialog.Panel>
          {draft.phase === 'sent' ? <ReportSent /> : <ReportForm draft={draft} />}
        </Dialog.Panel>
        <Dialog.Footer>
          <ReportActions draft={draft} onClose={close} />
        </Dialog.Footer>
      </Dialog.Root>
    );
  },
);
