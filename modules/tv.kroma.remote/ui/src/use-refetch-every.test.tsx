// @vitest-environment jsdom
import { type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { renderHook, waitFor } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import { describe, expect, it } from 'vitest';
import { type RemoteAccessView, useStatus } from './api.gen';
import { useRefetchEvery } from './use-refetch-every.hook';

const VIEW: RemoteAccessView = {
  enabled: true,
  url: '',
  hasToken: true,
  status: { running: true, connecting: false, connections: 1, binaryFound: true, logs: [] },
  direct: false,
  directStatus: { state: 'off', behindAnotherRouter: false, certifiable: false },
};

function useLiveStatus(): RemoteAccessView {
  const view = useStatus();
  useRefetchEvery('/remote', 10);
  return view;
}

function suspending(host: ModuleHost) {
  return function Suspending({ children }: Readonly<{ children: ReactNode }>) {
    const Host = host.wrapper;
    return (
      <Host>
        <Suspense fallback={null}>{children}</Suspense>
      </Host>
    );
  };
}

function render(answers: Record<string, unknown>) {
  const host = moduleHost(answers);
  return { host, hook: renderHook(useLiveStatus, { wrapper: suspending(host) }) };
}

function asked(host: ModuleHost): number {
  return host.requests.filter((request) => request.route === 'GET /remote').length;
}

describe('useRefetchEvery', () => {
  it('asks the route again on every tick', async () => {
    const { host } = render({ 'GET /remote': VIEW });

    await waitFor(() => expect(asked(host)).toBeGreaterThanOrEqual(3));
  });

  it('keeps the last answer when a later one fails', async () => {
    const answers: Record<string, unknown> = { 'GET /remote': VIEW };
    const { host, hook } = render(answers);
    await waitFor(() => expect(hook.result.current).toEqual(VIEW));

    answers['GET /remote'] = new Error('gone');
    const before = asked(host);
    await waitFor(() => expect(asked(host)).toBeGreaterThan(before + 1));

    expect(hook.result.current).toEqual(VIEW);
  });

  it('stops asking once the page is gone', async () => {
    const { host, hook } = render({ 'GET /remote': VIEW });
    await waitFor(() => expect(asked(host)).toBeGreaterThanOrEqual(2));

    hook.unmount();
    const after = asked(host);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(asked(host)).toBe(after);
  });
});
