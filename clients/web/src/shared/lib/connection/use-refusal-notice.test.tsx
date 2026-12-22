// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import type { MessageKey } from '@kromatv/i18n';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { PageProviders, pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { useRefusalNotice } from './use-refusal-notice.hook';

interface AskProps {
  answer: Promise<void>;
  fallback?: MessageKey;
}

function Ask({ answer, fallback }: Readonly<AskProps>) {
  const sayRefused = useRefusalNotice(fallback);
  return (
    <button type="button" onClick={() => void answer.catch(sayRefused)}>
      Ask
    </button>
  );
}

function Page(props: Readonly<AskProps>) {
  const [open, setOpen] = useState(true);
  return (
    <>
      {open ? <Ask {...props} /> : null}
      <button type="button" onClick={() => setOpen(false)}>
        Leave
      </button>
    </>
  );
}

function show(fallback?: MessageKey) {
  const { promise, refuse } = pendingAnswer<void>();
  render(
    <StrictMode>
      <PageProviders runtime={createWebTestRuntime({})}>
        <Page answer={promise} fallback={fallback} />
      </PageProviders>
    </StrictMode>,
  );
  fireEvent.click(screen.getByText('Ask'));
  return (reason: unknown) => act(async () => refuse(reason));
}

describe('the notice of a refusal', () => {
  it('gives the reason in the words of the server', async () => {
    const refuse = show();

    await refuse(new KromaApiError(409, 'failed (409)', { error: 'Someone used it' }));

    expect(screen.getByText('Someone used it')).toBeTruthy();
  });

  it.each([
    { fallback: undefined, said: 'The server hit an unexpected error. Try again in a moment.' },
    { fallback: 'requests.actionFailed', said: 'Action failed' },
  ] as const)('says "$said" when the server gave none', async ({ fallback, said }) => {
    const refuse = show(fallback);

    await refuse(new Error('offline'));

    expect(screen.getByText(said)).toBeTruthy();
  });

  it('is not given once the person has left what they asked from', async () => {
    const refuse = show('requests.actionFailed');
    fireEvent.click(screen.getByText('Leave'));

    await refuse(new Error('offline'));

    expect(screen.queryByText('Action failed')).toBeNull();
  });
});
