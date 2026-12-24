import { type Answers, type LentByShell, moduleHost } from '@kromatv/module-sdk/testing';
import { ConfirmHost, KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import type { Licence, PlusOutcome, PlusView, RemoteAccessView } from './api.gen';

const TERABYTE = 1024 ** 4;

export const LICENCE: Licence = {
  plan: 'plus-home',
  standing: { state: 'active', bps: 100_000_000 },
  traffic: { used: TERABYTE / 4, included: TERABYTE, resetsAt: Date.UTC(2100, 0, 15) / 1000 },
  paidUntil: Date.UTC(2100, 5, 15) / 1000,
  endsAt: Date.UTC(2100, 5, 29) / 1000,
  renews: true,
  isManaged: true,
};

export const FREE: PlusView = { isSupported: true, isUnpaid: false, isBuying: false };
export const LICENSED: PlusView = { ...FREE, licence: LICENCE };

export const VIEW: RemoteAccessView = {
  enabled: false,
  url: 'https://tv.example.org',
  hasToken: true,
  status: {
    running: true,
    connecting: false,
    connections: 2,
    binaryFound: true,
    binaryVersion: 'cloudflared version 2026.10.7',
    logs: ['connected to edge'],
  },
  direct: false,
  directStatus: { state: 'off', behindAnotherRouter: false, certifiable: false },
};

const OF_THE_PAGE: Answers = {
  'GET /remote': VIEW,
  'GET /admin/network/public-route': { state: 'closed' },
};

export const outcome = (told: Partial<PlusOutcome> = {}): PlusOutcome => ({ view: FREE, ...told });

const inputHost = createInputTestHost();

export function click(element: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

export const press = (name: string) => click(screen.getByRole('button', { name }));

/** Mounts `page` in a shell that asks its questions, once what it reads has answered. */
export async function mount(page: ReactNode, answers: Answers, lent?: LentByShell) {
  const host = moduleHost(Object.assign(answers, { ...OF_THE_PAGE, ...answers }), lent);
  const Host = host.wrapper;
  await act(async () => {
    inputHost.render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <ConfirmHost>
          <Host>
            <Suspense fallback="waiting">{page}</Suspense>
          </Host>
        </ConfirmHost>
      </KitProvider>,
    );
    await Promise.resolve();
  });
  return host;
}
