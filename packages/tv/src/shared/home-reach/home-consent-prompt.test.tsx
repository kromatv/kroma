// @vitest-environment jsdom
import { ModuleId } from '@kromatv/client/modules';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createHomeConsent } from '#tv/shared/home-reach/home-consent';
import { HomeConsentPrompt } from '#tv/shared/home-reach/home-consent-prompt.component';
import { HomeConsentProvider } from '#tv/shared/home-reach/use-home-reach.hook';

interface Shown {
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}

const shown = vi.hoisted(() => {
  const state: { last: Shown | null } = { last: null };
  return state;
});

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useT: () => (key: string, vars?: Record<string, string>) =>
    vars ? `${key} ${Object.values(vars).join(' ')}` : key,
}));

vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  ConfirmDialog: (props: Shown) => {
    shown.last = props;
    return <p>{props.title}</p>;
  },
}));

const QUESTION = {
  module: ModuleId.parse('tv.kroma.lights'),
  name: 'Lumières',
  host: '192.168.1.20',
};

function asking(consent: ReturnType<typeof createHomeConsent>): Promise<boolean> {
  let answer = Promise.resolve(false);
  act(() => {
    answer = consent.ask(QUESTION);
  });
  return answer;
}

function within(consent: ReturnType<typeof createHomeConsent>) {
  return ({ children }: Readonly<{ children: ReactNode }>) => (
    <HomeConsentProvider value={consent}>{children}</HomeConsentProvider>
  );
}

describe('the question on screen', () => {
  it('shows nothing outside an app root and while no module waits', () => {
    const consent = createHomeConsent(null);

    const outside = render(<HomeConsentPrompt />);
    const idle = render(<HomeConsentPrompt />, { wrapper: within(consent) });

    expect(outside.container.textContent).toBe('');
    expect(idle.container.textContent).toBe('');
  });

  it('names the module and the address, and answers with the button pressed', async () => {
    const consent = createHomeConsent(null);
    const view = render(<HomeConsentPrompt />, { wrapper: within(consent) });

    const allowed = asking(consent);
    const asked = shown.last;
    act(() => {
      asked?.onConfirm();
    });

    expect(asked?.title).toBe('homeReach.title Lumières');
    expect(asked?.description).toBe('homeReach.message Lumières 192.168.1.20');
    expect(asked?.confirmLabel).toBe('homeReach.allow');
    expect(asked?.cancelLabel).toBe('homeReach.decline');
    expect(await allowed).toBe(true);
    expect(view.container.textContent).toBe('');
  });

  it('declines when the panel is closed', async () => {
    const consent = createHomeConsent(null);
    render(<HomeConsentPrompt />, { wrapper: within(consent) });

    const declined = asking(consent);
    act(() => {
      shown.last?.onClose();
    });

    expect(await declined).toBe(false);
  });
});
