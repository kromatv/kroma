import { apiErrorText, KromaApiError } from '@kromatv/client';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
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
import { type ErrorComponentProps, useRouter, useRouterState } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import { directAddress } from '#web/shared/lib/device/app-shell';
import { useLater } from '#web/shared/lib/use-later.hook';
import { PAGE_RADIAL } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

type Kind = 'notFound' | 'unauthorized' | 'forbidden' | 'server' | 'unreachable';

const COPY: Record<Kind, { code?: string; title: MessageKey; body: MessageKey }> = {
  notFound: { code: '404', title: 'error.notFoundTitle', body: 'error.notFoundBody' },
  unauthorized: { code: '401', title: 'error.unauthorizedTitle', body: 'error.unauthorizedBody' },
  forbidden: { code: '403', title: 'error.forbiddenTitle', body: 'error.forbiddenBody' },
  server: { code: '500', title: 'error.serverTitle', body: 'error.serverBody' },
  unreachable: { title: 'error.unreachableTitle', body: 'error.unreachableBody' },
};

const NO_ANSWER = /fetch|load failed/i;

const isUnanswered = (error: unknown) =>
  error instanceof TypeError && NO_ANSWER.test(error.message);

function kindOf(error: unknown): Kind {
  const status = error instanceof KromaApiError ? error.status : undefined;
  if (status === 404) {
    return 'notFound';
  }
  if (status === 401) {
    return 'unauthorized';
  }
  if (status === 403) {
    return 'forbidden';
  }
  return isUnanswered(error) ? 'unreachable' : 'server';
}

function ErrorScreen({
  kind,
  detail,
  trace,
  onRetry,
  signIn,
}: Readonly<{
  kind: Kind;
  detail?: string | null;
  trace?: string | null;
  onRetry?: () => void;
  signIn?: HostElement;
}>) {
  const t = useT();
  const { code, title, body } = COPY[kind];

  return (
    <main className={classes(s.screen)}>
      <Box flex w="100%" maxW={440}>
        <EmptyState.Root size="md" layout="fill">
          <Box mb={22} opacity={0.9}>
            <Logo size={20} />
          </Box>

          {code ? (
            <EmptyState.Media variant="plain">
              <div className={classes(s.numeral)}>{code}</div>
            </EmptyState.Media>
          ) : null}

          <Text variant="h2" level={1} textAlign="center">
            {t(title)}
          </Text>
          <EmptyState.Hint>{t(body)}</EmptyState.Hint>

          {detail ? <EmptyState.Detail>{detail}</EmptyState.Detail> : null}

          {trace ? <Trace trace={trace} /> : null}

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
              <Button
                variant={signIn ? 'glass' : 'primary'}
                size="sm"
                icon="home"
                label={t('error.home')}
                asChild
              >
                <RouteLink to="/" />
              </Button>
            </Row>
          </EmptyState.Actions>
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

// A gradient clipped to its glyphs has no React Native spelling.

/** Router `defaultErrorComponent`: a thrown error (loader/component). Picks the
 * variant from the error's status and offers a retry that re-runs the route. */
export function RouteError({ error, reset }: Readonly<ErrorComponentProps>) {
  const router = useRouter();
  const href = useRouterState({ select: (state) => state.location.href });
  const kind = kindOf(error);

  const retries: Partial<Record<Kind, () => void>> = {
    server: () => {
      reset();
      void router.invalidate();
    },
    unreachable: () => location.assign(directAddress(location.href)),
  };

  // After a 401 the account may still be cached, so the gate would not show.
  const signIn =
    kind === 'unauthorized' ? <RouteLink to="/login" search={{ redirect: href }} /> : undefined;

  const detail = kind === 'server' ? apiErrorText(error, '') || null : null;
  const trace = kind === 'server' ? traceOf(error) : null;
  return (
    <ErrorScreen
      kind={kind}
      detail={detail}
      trace={trace}
      onRetry={retries[kind]}
      signIn={signIn}
    />
  );
}

function traceOf(error: unknown): string | null {
  if (error instanceof Error && error.stack) {
    return error.stack;
  }
  if (error instanceof KromaApiError) {
    return `${error.name}: ${error.message}`;
  }
  return String(error) || null;
}

function Trace({ trace }: Readonly<{ trace: string }>) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const later = useLater();
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(trace);
      setCopied(true);
      later(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }, [trace, later]);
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
            <Button
              variant="ghost"
              size="sm"
              icon={copied ? 'check' : 'copy'}
              label={copied ? t('common.copied') : t('common.copy')}
              onPress={() => void copy()}
            />
          </Box>
        </Box>
      </Disclosure.Root>
    </Box>
  );
}

/** Router `defaultNotFoundComponent`: an unmatched route (404). */
export function NotFound() {
  return <ErrorScreen kind="notFound" />;
}
