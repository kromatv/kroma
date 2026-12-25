import { type Answers, type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { ConfirmHost, KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { type ReactElement, Suspense } from 'react';
import { expect } from 'vitest';

const inputHost = createInputTestHost();

/** Presses `element`, past the guard against a second press in one frame. */
export function click(element: HTMLElement): void {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

/** Renders `ui` as the console mounts this module, its server answering with
 *  `answers`, and waits for the first reads to land. */
export async function onStage(ui: ReactElement, answers: Answers): Promise<ModuleHost> {
  const host = moduleHost(answers);
  const Host = host.wrapper;
  await act(() =>
    Promise.resolve(
      inputHost.render(
        <KitProvider config={{ entry: { physicalKeyboard: true } }}>
          <I18nProvider locale="en">
            <ConfirmHost>
              <Host>
                <Suspense fallback="waiting">{ui}</Suspense>
              </Host>
            </ConfirmHost>
          </I18nProvider>
        </KitProvider>,
      ),
    ),
  );
  await waitFor(() => expect(screen.queryByText('waiting')).toBeNull());
  return host;
}
