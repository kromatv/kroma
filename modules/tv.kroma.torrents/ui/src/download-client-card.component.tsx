import { type ModuleTranslate, useT } from '@kromatv/module-sdk';
import {
  Badge,
  Box,
  Button,
  type ColorValue,
  Icon,
  IconButton,
  Row,
  Spinner,
  Surface,
  Switch,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import type { ClientTestResult } from './api.gen';
import { protocolLabel } from './protocol';
import type { DownloadClientView } from './schemas';

/** Where a client's connection test stands. */
export type ClientTestState = { busy?: boolean; result?: ClientTestResult; error?: string };

interface DownloadClientCardProps {
  client: DownloadClientView;
  test?: ClientTestState;
  onToggle: (enabled: boolean) => void;
  onTest: () => void;
  onEdit?: () => void;
}

const sDefinition = styles({
  footRule: { borderTopWidth: 1, borderTopColor: 'tint/6' },
});

function ClientMark({ builtin }: Readonly<{ builtin: boolean }>) {
  return (
    <Box w={40} h={40} shrink={0} center radius="xl" border="borderStrong" bg="surface2">
      <Icon name={builtin ? 'cpu' : 'server'} size={18} thickness={1.8} color="accent" />
    </Box>
  );
}

function ClientTitle({ client }: Readonly<{ client: DownloadClientView }>) {
  const t = useT();
  return (
    <Box flex minW={0} gap={6}>
      <Text variant="label" lines={2}>
        {client.name}
      </Text>
      <Row wrap gap={6}>
        <Badge tone="info">{client.builtin ? t('dlclients.embedded') : client.kind}</Badge>
        {client.protocols.map((p) => (
          <Badge key={p} tone="neutral">
            {protocolLabel(t, p)}
          </Badge>
        ))}
      </Row>
      {/* A sentence wraps; an address does not, because a URL has
          no spaces to wrap at and would push the row open again. */}
      <Text variant="meta" color="textDim" lines={client.builtin ? undefined : 1}>
        {client.builtin ? t('dlclients.embeddedSub') : client.url}
      </Text>
    </Box>
  );
}

const SLOW_START_MS = 45_000;

const STATE_TONE = {
  ready: 'success',
  starting: 'text/45',
  stopped: 'text/30',
  unknown: 'text/30',
} as const;

interface Outcome {
  color: ColorValue;
  text: string;
}

function slowMinutes(client: DownloadClientView): number | null {
  const waited = client.startingForMs ?? 0;
  return client.state === 'starting' && waited >= SLOW_START_MS
    ? Math.max(1, Math.floor(waited / 60_000))
    : null;
}

function EngineState({ client }: Readonly<{ client: DownloadClientView }>) {
  const t = useT();
  const minutes = slowMinutes(client);
  return (
    <Row gap={6} align="center" shrink={1} minW={0}>
      {client.state === 'starting' ? <Spinner size={12} /> : null}
      <Text
        variant="meta"
        color={minutes === null ? STATE_TONE[client.state] : 'accentText'}
        lines={1}
      >
        {minutes === null
          ? t(`dlclients.state.${client.state}`)
          : t('dlclients.state.startingSlow', { minutes: String(minutes) })}
      </Text>
    </Row>
  );
}

function testOutcome(test: ClientTestState, t: ModuleTranslate): Outcome {
  const error = test.error ?? test.result?.error;
  if (test.busy) {
    return { color: 'text/45', text: t('dlclients.testing') };
  }
  if (error) {
    return { color: 'dangerHover', text: error };
  }
  if (test.result?.ok) {
    return { color: 'success', text: test.result.version ?? '' };
  }
  return { color: 'text/30', text: t('dlclients.notTested') };
}

function TestLine({ test }: Readonly<{ test: ClientTestState }>) {
  const t = useT();
  const { color, text } = testOutcome(test, t);
  return (
    <Text variant="meta" color={color} shrink={1} minW={0}>
      {text}
    </Text>
  );
}

function EngineLine({
  client,
  test,
}: Readonly<{ client: DownloadClientView; test?: ClientTestState }>) {
  if (test === undefined && client.state !== 'unknown') {
    return <EngineState client={client} />;
  }
  return <TestLine test={test ?? {}} />;
}

interface CardFootProps {
  client: DownloadClientView;
  test?: ClientTestState;
  onTest: () => void;
  onEdit?: () => void;
}

function CardFoot({ client, test, onTest, onEdit }: Readonly<CardFootProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Row between gap={12} mt={14} pt={12} style={s.footRule}>
      <EngineLine client={client} test={test} />
      <Row gap={8}>
        <Button
          variant="glass"
          size="sm"
          label={t('dlclients.test')}
          onPress={onTest}
          loading={test?.busy}
        />
        {onEdit ? <IconButton icon="pencil" label={t('dlclients.edit')} onPress={onEdit} /> : null}
      </Row>
    </Row>
  );
}

/** One download client as a card: its name with its kind and protocols under
 *  it, the switch that turns it on, and how its engine or last test stands. */
export function DownloadClientCard({
  client,
  onToggle,
  ...foot
}: Readonly<DownloadClientCardProps>) {
  return (
    <Surface elevated border="border" pad="none" p={18}>
      <Row align="flex-start" between gap={16}>
        <Row flex minW={0} gap={12} align="flex-start">
          <ClientMark builtin={client.builtin} />
          <ClientTitle client={client} />
        </Row>
        <Switch checked={client.enabled} onCheckedChange={onToggle} label={client.name} />
      </Row>
      <CardFoot client={client} {...foot} />
    </Surface>
  );
}
