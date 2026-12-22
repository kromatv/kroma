import { type Answers, type LentByShell, moduleHost } from '@kromatv/module-sdk/testing';
import { ConfirmHost, KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import type { Licence, PlusOutcome, PlusView } from './api.gen';

const TERABYTE = 1024 ** 4;

export const LICENCE: Licence = {
  plan: 'plus-10',
  standing: { state: 'active', bps: 100_000_000 },
  accounts: { count: 4, included: 10 },
  traffic: { used: TERABYTE / 4, included: TERABYTE, resetsAt: Date.UTC(2100, 0, 15) / 1000 },
  paidUntil: Date.UTC(2100, 5, 15) / 1000,
  endsAt: Date.UTC(2100, 5, 29) / 1000,
  renews: true,
  isManaged: true,
};

export const FREE: PlusView = { isSupported: true, isUnpaid: false, isBuying: false };
export const LICENSED: PlusView = { ...FREE, licence: LICENCE };

export const outcome = (told: Partial<PlusOutcome> = {}): PlusOutcome => ({ view: FREE, ...told });

const inputHost = createInputTestHost();

export function click(element: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

export const press = (name: string) => click(screen.getByRole('button', { name }));

/** Mounts `page` in a shell that asks its questions, once what it reads has answered. */
export async function mount(page: ReactNode, answers: Answers, lent?: LentByShell) {
  const host = moduleHost(answers, lent);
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
