import { signedInUser } from '@kromatv/client/test';
import { FlowId, FlowResult, ProviderId } from '@kromatv/client/sso';
import type { FlowEnd } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/provider-sign-in', () => ({ isTestFlow: (flow: string) => flow === 'test' }));

import { type Arrival, settleReturn } from './provider-return';

const LEA = signedInUser({ id: 'u-1', username: 'lea' });

function ended(result: FlowResult): FlowEnd {
  return {
    purpose: 'signIn',
    provider: ProviderId.parse('p0'),
    returnTo: '/',
    keys: { flowId: FlowId.parse('f1'), secret: 's', code: 'c' },
    result,
  };
}

function arrival(change: Partial<Arrival> & { answer?: Promise<FlowEnd | null> } = {}) {
  const went: string[] = [];
  const adopted: string[] = [];
  const { answer = Promise.resolve(null), ...rest } = change;
  const shown: Arrival = {
    flow: 'f1',
    code: 'c',
    serverUrl: 'https://kroma.example',
    signedIn: false,
    auth: () => ({ resume: () => answer }),
    adopt: (serverUrl) => adopted.push(serverUrl),
    router: {
      back: () => went.push('back'),
      canGoBack: () => true,
      replace: (href) => went.push(href),
    },
    ...rest,
  };
  return { shown, went, adopted };
}

const session = (first: { isNew?: true } = {}) =>
  FlowResult.parse({ status: 'signedIn', token: 't', accessToken: 'a', user: LEA, ...first });

describe('a provider return link the router opens', () => {
  it('steps back to the console for an admin test, whose own browser collects it', () => {
    const { shown, went } = arrival({ flow: 'test' });

    settleReturn(shown);

    expect(went).toEqual(['back']);
  });

  it('opens the app on a sign-in it collects', async () => {
    const { shown, went, adopted } = arrival({ answer: Promise.resolve(ended(session())) });

    settleReturn(shown);

    await vi.waitFor(() => expect(went).toEqual(['/(app)/(tabs)']));
    expect(adopted).toEqual(['https://kroma.example']);
  });

  it('welcomes a person who comes in for the first time', async () => {
    const answer = Promise.resolve(ended(session({ isNew: true })));
    const { shown, went, adopted } = arrival({ answer });

    settleReturn(shown);

    await vi.waitFor(() => expect(went).toEqual(['/(app)/welcome']));
    expect(adopted).toEqual(['https://kroma.example']);
  });

  it('goes back to the sign-in screen when the flow ended another way, or elsewhere', async () => {
    const refused = arrival({
      answer: Promise.resolve(ended({ status: 'refused', reason: 'provider.access_denied' })),
    });
    const lost = arrival({ answer: Promise.reject(new Error('offline')) });

    settleReturn(refused.shown);
    settleReturn(lost.shown);

    await vi.waitFor(() =>
      expect([...refused.went, ...lost.went]).toEqual(['/sign-in', '/sign-in']),
    );
  });

  it('collects a test the console can no longer be reached from', async () => {
    const { shown, went } = arrival({
      flow: 'test',
      router: { back: () => undefined, canGoBack: () => false, replace: (href) => went.push(href) },
    });

    settleReturn(shown);

    await vi.waitFor(() => expect(went).toEqual(['/sign-in']));
  });

  it('leaves a link that names no server or no flow for the sign-in screen', () => {
    const nowhere = arrival({ serverUrl: null });
    const nothing = arrival({ flow: undefined });

    settleReturn(nowhere.shown);
    settleReturn(nothing.shown);

    expect([...nowhere.went, ...nothing.went]).toEqual(['/sign-in', '/sign-in']);
  });

  it('leaves a link with nothing to collect for the home screen of a signed-in person', () => {
    const { shown, went } = arrival({ code: undefined, signedIn: true });

    settleReturn(shown);

    expect(went).toEqual(['/(app)/(tabs)']);
  });
});
