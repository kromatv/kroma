import { useT } from '@kromatv/module-sdk';
import {
  Badge,
  Box,
  Button,
  Divider,
  Icon,
  IconButton,
  Row,
  Surface,
  Switch,
  Text,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  type IndexerTestResult,
  type IndexerView,
  useTestIndexer,
  useUpdateIndexer,
} from './api.gen';

type Translate = ReturnType<typeof useT>;

type TestState = Readonly<{
  busy: boolean;
  result: IndexerTestResult | undefined;
  error: string | null;
}>;

type Line = Readonly<{ color: 'textDim' | 'dangerHover' | 'success'; text: string }>;

/** One configured indexer: its switch, its badges, and a live test. */
export function IndexerCard({ ix, onEdit }: Readonly<{ ix: IndexerView; onEdit: () => void }>) {
  return (
    <Surface elevated border="border">
      <Heading ix={ix} />
      <Badges ix={ix} />
      <Box mt={16}>
        <Divider color="tint/6" />
        <Test ix={ix} onEdit={onEdit} />
      </Box>
    </Surface>
  );
}

function Heading({ ix }: Readonly<{ ix: IndexerView }>) {
  const t = useT();
  const update = useUpdateIndexer();
  return (
    <Box row align="flex-start" between gap={16}>
      <Row shrink={1} minW={0} gap={14}>
        <Row center w={44} h={44} shrink={0} radius="lg" border="borderStrong" bg="surface2">
          <Icon name="antenna" size={20} thickness={1.8} color="accent" />
        </Row>
        <Box shrink={1} minW={0}>
          <Row gap={10}>
            <Text variant="cardTitle" lines={1} shrink={1} minW={0}>
              {ix.name}
            </Text>
            {ix.enabled ? null : <Badge tone="neutral">{t('indexers.disabled')}</Badge>}
          </Row>
          <Text variant="meta" color="textDim" lines={1} mt={2}>
            {ix.url}
          </Text>
        </Box>
      </Row>
      <Switch
        checked={ix.enabled}
        onCheckedChange={(enabled) => void update.run({ id: ix.id, enabled })}
        label={ix.name}
      />
    </Box>
  );
}

function Badges({ ix }: Readonly<{ ix: IndexerView }>) {
  const t = useT();
  const builtin = ix.kind === 'builtin';
  return (
    <Row wrap gap={8} mt={14}>
      <Badge tone={builtin ? 'warning' : 'info'}>
        {builtin ? t('indexers.builtin') : t('indexers.torznab')}
      </Badge>
      <Badge tone="info">{t('indexers.cats', { cats: ix.categories.join(', ') })}</Badge>
      {ix.priority === 0 ? null : (
        <Badge tone="neutral">{t('indexers.prio', { prio: String(ix.priority) })}</Badge>
      )}
      {ix.hasApiKey ? <Badge tone="success">{t('indexers.keySet')}</Badge> : null}
    </Row>
  );
}

function Test({ ix, onEdit }: Readonly<{ ix: IndexerView; onEdit: () => void }>) {
  const t = useT();
  const test = useTestIndexer();
  const [result, setResult] = useState<IndexerTestResult>();
  const run = async () => {
    setResult(await test.run({ id: ix.id }));
  };
  const line = testLine(t, ix, { busy: test.busy, result, error: test.error });
  return (
    <Row between gap={12} pt={14}>
      <Text variant="meta" color={line.color} lines={1} shrink={1} minW={0}>
        {line.text}
      </Text>
      <Row gap={8}>
        <Button
          variant="glass"
          size="sm"
          label={t('indexers.test')}
          onPress={() => void run()}
          loading={test.busy}
        />
        <IconButton icon="pencil" label={t('indexers.edit')} onPress={onEdit} />
      </Row>
    </Row>
  );
}

function testLine(t: Translate, ix: IndexerView, test: TestState): Line {
  if (test.busy) {
    return { color: 'textDim', text: t('indexers.testing') };
  }
  const failure = test.error ?? test.result?.error;
  if (failure) {
    return { color: 'dangerHover', text: failure };
  }
  return test.result ? { color: 'success', text: passed(t, test.result) } : lastOutcome(t, ix);
}

function passed(t: Translate, result: IndexerTestResult): string {
  const ok = t('indexers.testOk', {
    ms: String(result.latencyMs),
    server: result.serverTitle ?? 'Torznab',
  });
  return result.supportsTmdb ? `${ok} · ${t('indexers.tmdbOk')}` : ok;
}

function lastOutcome(t: Translate, ix: IndexerView): Line {
  if (ix.lastError) {
    return { color: 'dangerHover', text: ix.lastError };
  }
  if (ix.lastOkAt) {
    return {
      color: 'textDim',
      text: t('indexers.lastOk', { date: new Date(ix.lastOkAt).toLocaleString() }),
    };
  }
  return { color: 'textDim', text: t('indexers.neverTested') };
}
