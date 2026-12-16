import type { FlowResult, TestReport } from '@kromatv/client/sso';
import { useT } from '@kromatv/ui';
import { Box, Button, Callout, Row, Text } from '@kromatv/ui/kit';
import type { SignInDraft } from '#admin/features/sign-in/sign-in-draft.hook';
import type { ProviderForm } from '#admin/shared/sign-in/sign-in-form';
import { reasonText } from '#admin/features/sign-in/sign-in-reasons';

function TestPassed({ report }: Readonly<{ report: TestReport }>) {
  const t = useT();
  const who = report.email ?? report.username ?? report.name ?? report.subject;
  const groups =
    report.groups.length > 0
      ? t('admin.signInTestGroups', { groups: report.groups.join(', ') })
      : t('admin.signInTestNoGroups');
  return (
    <Callout.Root tone={report.admitted ? 'success' : 'accent'} icon="circle-check">
      <Callout.Title>{t('admin.signInTestPassed', { who })}</Callout.Title>
      <Callout.Detail>
        {groups} {t(report.admitted ? 'admin.signInTestAdmitted' : 'admin.signInTestNotAdmitted')}
      </Callout.Detail>
    </Callout.Root>
  );
}

function TestResult({ result }: Readonly<{ result: FlowResult }>) {
  const t = useT();
  if (result.status === 'tested') {
    return <TestPassed report={result.report} />;
  }
  const reason = result.status === 'failed' || result.status === 'refused' ? result.reason : '';
  return (
    <Callout.Root tone="danger" icon="alert-triangle">
      <Callout.Title>{t('admin.signInTestFailed')}</Callout.Title>
      <Callout.Detail>{reasonText(reason, t)}</Callout.Detail>
    </Callout.Root>
  );
}

function TestHint({ blocked, live }: Readonly<{ blocked: boolean; live: boolean }>) {
  const t = useT();
  if (live && !blocked) {
    return null;
  }
  return (
    <Row grow={1} shrink={1} minW={0}>
      <Text variant="meta" color="textDim">
        {t(blocked ? 'admin.signInSaveFirst' : 'admin.signInEnabledHint')}
      </Text>
    </Row>
  );
}

function TestAction({
  provider: p,
  draft,
}: Readonly<{ provider: ProviderForm; draft: SignInDraft }>) {
  const t = useT();
  const blocked = draft.unsaved || !p.id;
  const testing = draft.testing === p.key;
  return (
    <Box row={{ base: false, md: true }} align={{ base: 'flex-start', md: 'center' }} gap={12}>
      <Button
        variant={p.live || blocked ? 'glass' : 'primary'}
        size="sm"
        icon="plug-connected"
        label={testing ? t('admin.signInTesting') : t('admin.signInTest')}
        onPress={() => void draft.test(p)}
        loading={testing}
        disabled={testing || blocked}
      />
      <TestHint blocked={blocked} live={p.live} />
    </Box>
  );
}

/** The test sign-in that takes a provider live: its button, what the last one
 * showed, and what stands between the provider and the sign-in screen. */
export function TestFields({
  provider: p,
  draft,
}: Readonly<{ provider: ProviderForm; draft: SignInDraft }>) {
  const t = useT();
  const { outcome } = draft;
  const result = outcome && outcome.provider === p.id ? outcome.result : null;
  return (
    <Box>
      <Text variant="overline" color="textDim" mb={12}>
        {t('admin.signInSectionTest')}
      </Text>
      {result ? (
        <Box mb={12} maxW={560}>
          <TestResult result={result} />
        </Box>
      ) : null}
      <TestAction provider={p} draft={draft} />
    </Box>
  );
}
