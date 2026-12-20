// @vitest-environment jsdom

import { NotificationId } from '@kromatv/client/notifications';
import { I18nProvider } from '@kromatv/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { addressPress, messagePress, NotificationPresses } from './notification-presses.component';

const seen = vi.hoisted(() => ({ navigate: vi.fn(), replace: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => seen.navigate,
  useRouter: () => ({ history: { replace: seen.replace } }),
}));

const N1 = NotificationId.parse('n1');
const worker = new EventTarget();

beforeEach(() => {
  Object.defineProperty(navigator, 'serviceWorker', { value: worker, configurable: true });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/');
});

function mount() {
  const press = vi.fn(() => Promise.resolve({ href: undefined, unread: 0, unseen: 0 }));
  const runtime = createWebTestRuntime({ notifications: { press } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <WebRuntimeProvider value={runtime}>
        <I18nProvider locale="en">
          <NotificationPresses />
        </I18nProvider>
      </WebRuntimeProvider>
    </QueryClientProvider>,
  );
  return press;
}

describe('what a press is read from', () => {
  it('takes a row and a button from the address', () => {
    expect(addressPress('#press=n1/approve')).toEqual({ id: N1, action: 'approve' });
    expect(addressPress('#top')).toBeUndefined();
  });

  it('takes only the worker message it knows', () => {
    expect(messagePress({ type: 'kroma.notification.press', id: 'n1', action: 'deny' })).toEqual({
      id: N1,
      action: 'deny',
    });
    expect(messagePress({ type: 'other', id: 'n1', action: 'deny' })).toBeUndefined();
    expect(
      messagePress({ type: 'kroma.notification.press', id: 'n1', action: '' }),
    ).toBeUndefined();
  });
});

describe('NotificationPresses', () => {
  it('presses what the address carries, then takes it out of the address', async () => {
    window.history.replaceState(null, '', '/requests?tab=all#press=n1/approve');

    const press = mount();

    await waitFor(() => expect(press).toHaveBeenCalledWith(N1, 'approve'));
    expect(seen.replace).toHaveBeenCalledWith('/requests?tab=all');
  });

  it('leaves an ordinary address alone', () => {
    window.history.replaceState(null, '', '/movies#cast');

    const press = mount();

    expect(press).not.toHaveBeenCalled();
    expect(seen.replace).not.toHaveBeenCalled();
  });

  it('takes a press the worker hands over and says so on its port', async () => {
    const press = mount();
    const port = { postMessage: vi.fn() };
    const message = Object.assign(new Event('message'), {
      data: { type: 'kroma.notification.press', id: 'n1', action: 'later' },
      ports: [port],
    });

    act(() => {
      worker.dispatchEvent(message);
    });

    expect(port.postMessage).toHaveBeenCalledWith('taken');
    await waitFor(() => expect(press).toHaveBeenCalledWith(N1, 'later'));
  });

  it('answers nothing to a message that is not a press', () => {
    const press = mount();
    const port = { postMessage: vi.fn() };
    const message = Object.assign(new Event('message'), { data: { type: 'x' }, ports: [port] });

    act(() => {
      worker.dispatchEvent(message);
    });

    expect(port.postMessage).not.toHaveBeenCalled();
    expect(press).not.toHaveBeenCalled();
  });
});
