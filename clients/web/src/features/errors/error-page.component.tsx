import { apiErrorText, KromaApiError, KromaSchemaError } from '@kromatv/client';
import { Box, Spinner } from '@kromatv/ui/kit';
import { type ErrorComponentProps, useRouter, useRouterState } from '@tanstack/react-router';
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { ErrorScreen, type Kind } from '#web/features/errors/error-screen.component';
import { directAddress } from '#web/shared/lib/device/app-shell';
import {
  isMissingPart,
  noteStart,
  startAgain,
  waitForServer,
} from '#web/shared/lib/device/start-again';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

const NO_ANSWER = /fetch|load failed/i;

const KINDS: Readonly<Record<number, Kind>> = {
  401: 'unauthorized',
  403: 'forbidden',
  404: 'notFound',
};

/** Whether what stands before the server answered in its place: an answer of
 * KROMA says what went wrong. */
const isFromProxy = (error: KromaApiError) => error.status > 501 && apiErrorText(error, '') === '';

const isUnanswered = (error: unknown) =>
  isMissingPart(error) || (error instanceof TypeError && NO_ANSWER.test(error.message));

function kindOf(error: unknown): Kind {
  if (error instanceof KromaApiError) {
    return isFromProxy(error) ? 'unreachable' : (KINDS[error.status] ?? 'server');
  }
  return isUnanswered(error) ? 'unreachable' : 'server';
}

/** Whether a newer build of the server is what this one trips over. */
const isOutdated = (error: unknown) => isMissingPart(error) || error instanceof KromaSchemaError;

const PATIENCE_MS = 4000;

type RecoveringProps = Readonly<{
  error: unknown;
  recover: (error: unknown) => void;
  children: ReactNode;
}>;

/** Holds back the error while the server may only be restarting, and goes on by
 * itself once it answers. */
function Recovering({ error, recover, children }: RecoveringProps) {
  const [isShown, setIsShown] = useState(false);
  const goOn = useEffectEvent((isWorthIt: boolean, from: unknown) =>
    isWorthIt ? recover(from) : setIsShown(true),
  );

  useEffect(() => {
    const wait = new AbortController();
    const patience = setTimeout(() => setIsShown(true), PATIENCE_MS);
    void waitForServer(wait.signal).then(
      (isWorthIt) => wait.signal.aborted || goOn(isWorthIt, error),
    );
    return () => {
      clearTimeout(patience);
      wait.abort();
    };
  }, [error]);

  return isShown ? (
    children
  ) : (
    <Box flex center py={160}>
      <Spinner />
    </Box>
  );
}

/** Router `defaultErrorComponent`: a thrown error (loader/component). After an
 * update, or while the server restarts, the app goes on by itself. For the rest
 * the variant comes from the error's status, with a retry that re-runs the route. */
export function RouteError({ error, reset }: Readonly<ErrorComponentProps>) {
  const router = useRouter();
  const kind = kindOf(error);
  const askAgain = () => {
    reset();
    void router.invalidate();
  };
  const recover = (from: unknown) => {
    if (isOutdated(from)) {
      void startAgain();
      return;
    }
    noteStart();
    askAgain();
  };
  const failure = <Failure kind={kind} error={error} onRetry={askAgain} />;
  if (kind !== 'unreachable' && !isOutdated(error)) {
    return failure;
  }
  return (
    <Recovering error={error} recover={recover}>
      {failure}
    </Recovering>
  );
}

type FailureProps = Readonly<{ kind: Kind; error: unknown; onRetry: () => void }>;

function Failure({ kind, error, onRetry }: FailureProps) {
  const href = useRouterState({ select: (state) => state.location.href });
  const retries: Partial<Record<Kind, () => void>> = {
    server: onRetry,
    unreachable: () => location.assign(directAddress(location.href)),
  };

  // After a 401 the account may still be cached, so the gate would not show.
  const signIn =
    kind === 'unauthorized' ? <RouteLink to="/login" search={{ redirect: href }} /> : undefined;

  return (
    <ErrorScreen
      kind={kind}
      detail={kind === 'server' ? apiErrorText(error, '') || null : null}
      trace={kind === 'server' ? traceOf(error) : null}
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

/** Router `defaultNotFoundComponent`: an unmatched route (404). */
export function NotFound() {
  return <ErrorScreen kind="notFound" />;
}
