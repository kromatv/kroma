import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  type ButtonProps,
  classes,
  color,
  Disclosure,
  EmptyState,
  type HostElement,
  Logo,
  Row,
  styles,
  Text,
} from '@kromatv/ui/kit';
import { useCallback, useState } from 'react';
import { useLater } from '#web/shared/lib/use-later.hook';
import { PAGE_RADIAL } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** What went wrong, as the person is told. */
export type Kind = 'notFound' | 'unauthorized' | 'forbidden' | 'server' | 'unreachable';

const COPY: Record<Kind, { code?: string; title: MessageKey; body: MessageKey }> = {
  notFound: { code: '404', title: 'error.notFoundTitle', body: 'error.notFoundBody' },
  unauthorized: { code: '401', title: 'error.unauthorizedTitle', body: 'error.unauthorizedBody' },
  forbidden: { code: '403', title: 'error.forbiddenTitle', body: 'error.forbiddenBody' },
  server: { code: '500', title: 'error.serverTitle', body: 'error.serverBody' },
  unreachable: { title: 'error.unreachableTitle', body: 'error.unreachableBody' },
};

interface ActionsProps {
  onRetry?: () => void;
  signIn?: HostElement;
}

function HomeButton({ variant }: Readonly<Pick<ButtonProps, 'variant'>>) {
  const t = useT();
  return (
    <Button variant={variant} size="sm" icon="home" label={t('error.home')} asChild>
      <RouteLink to="/" />
    </Button>
  );
}

function Actions({ onRetry, signIn }: Readonly<ActionsProps>) {
  const t = useT();
  return (
    <EmptyState.Actions>
      <Row wrap justify="center" gap={12}>
        {onRetry ? (
          <Button
            variant="glass"
            size="sm"
            icon="refresh"
            label={t('error.retry')}
            onPress={onRetry}
          />
        ) : null}
        {signIn ? (
          <Button size="sm" icon="login" label={t('auth.login')} asChild>
            {signIn}
          </Button>
        ) : null}
        <HomeButton variant={signIn ? 'glass' : 'primary'} />
      </Row>
    </EmptyState.Actions>
  );
}

function Said({ kind }: Readonly<{ kind: Kind }>) {
  const t = useT();
  const { code, title, body } = COPY[kind];
  return (
    <>
      {code ? (
        <EmptyState.Media variant="plain">
          <div className={classes(s.numeral)}>{code}</div>
        </EmptyState.Media>
      ) : null}
      <Text variant="h2" level={1} textAlign="center">
        {t(title)}
      </Text>
      <EmptyState.Hint>{t(body)}</EmptyState.Hint>
    </>
  );
}

interface ErrorScreenProps extends ActionsProps {
  kind: Kind;
  detail?: string | null;
  trace?: string | null;
}

/** A whole page for one thing that went wrong, and what can be done about it. */
export function ErrorScreen({ kind, detail, trace, ...actions }: Readonly<ErrorScreenProps>) {
  return (
    <main className={classes(s.screen)}>
      <Box flex w="100%" maxW={440}>
        <EmptyState.Root size="md" layout="fill">
          <Box mb={22} opacity={0.9}>
            <Logo size={20} />
          </Box>
          <Said kind={kind} />
          {detail ? <EmptyState.Detail>{detail}</EmptyState.Detail> : null}
          {trace ? <Trace trace={trace} /> : null}
          <Actions {...actions} />
        </EmptyState.Root>
      </Box>
    </main>
  );
}

// A line height is in px, as in React Native: a bare ratio collapses the glyph.
const NUMERAL = 104;

const s = styles({
  screen: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    minHeight: '100vh',
    px: 24,
    backgroundImage: PAGE_RADIAL,
  },
  numeral: {
    fontFamily: 'var(--font-display)',
    fontSize: NUMERAL,
    fontWeight: '800',
    lineHeight: NUMERAL,
    letterSpacing: '-0.04em',
    color: 'transparent',
    backgroundImage: `linear-gradient(180deg, ${color('text')} 0%, ${color('text/28')} 100%)`,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
  },
});

function CopyButton({ text }: Readonly<{ text: string }>) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const later = useLater();
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      later(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }, [text, later]);
  return (
    <Button
      variant="ghost"
      size="sm"
      icon={copied ? 'check' : 'copy'}
      label={copied ? t('common.copied') : t('common.copy')}
      onPress={() => void copy()}
    />
  );
}

function Trace({ trace }: Readonly<{ trace: string }>) {
  const t = useT();
  return (
    <Box mt={20} w="100%">
      <Disclosure.Root>
        <Disclosure.Trigger>{t('error.technicalDetails')}</Disclosure.Trigger>
        <Box gap={10}>
          <Box
            bg="surface1"
            border="border"
            radius="md"
            px={14}
            py={12}
            maxH={224}
            overflow="scroll"
          >
            <Text variant="meta" font="mono" color="textDim">
              {trace}
            </Text>
          </Box>
          <Box self="flex-end">
            <CopyButton text={trace} />
          </Box>
        </Box>
      </Disclosure.Root>
    </Box>
  );
}
