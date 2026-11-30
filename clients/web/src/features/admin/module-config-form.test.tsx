// @vitest-environment jsdom
import { createQueryClient } from '@kromatv/client/query';
import { ModuleId, type ModuleConfigForm as Form } from '@kromatv/client/modules';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ModuleConfigForm } from '#web/features/admin/module-config-form.component';
import { createWebRuntime } from '#web/shared/lib/api';
import { WebRuntimeProvider } from '#web/shared/lib/web-runtime';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const NOTES = ModuleId.parse('com.example.notes');

const FORM: Form = {
  fields: [
    { key: 'limit', label: 'Notes per title', type: 'number', min: 1, max: 50, help: '1 to 50' },
    { key: 'apiKey', label: 'API key', type: 'string', secret: true },
  ],
  values: { limit: 10 },
  secrets: { apiKey: true },
};

function drawn() {
  const runtime = createWebRuntime({
    client: createQueryClient({ baseUrl: 'http://kroma.test', authToken: 't' }),
  });
  vi.spyOn(runtime.client.modules, 'config').mockResolvedValue(FORM);
  const save = vi.spyOn(runtime.client.modules, 'saveConfig').mockResolvedValue(FORM);
  render(
    <QueryClientProvider client={runtime.queryClient}>
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <WebRuntimeProvider value={runtime}>
            <ModuleConfigForm moduleId={NOTES} />
          </WebRuntimeProvider>
        </I18nProvider>
      </KitProvider>
    </QueryClientProvider>,
  );
  return save;
}

function press(label: string) {
  clearPressGuard();
  fireEvent.click(screen.getByLabelText(label));
}

it('draws each setting the server worded, with its help and a set secret saying so', async () => {
  drawn();

  await screen.findByText('1 to 50');

  expect(screen.getByLabelText('API key').getAttribute('placeholder')).toBe(
    'Paste a new value to replace it',
  );
  expect(screen.getByLabelText('Save').getAttribute('aria-disabled')).toBe('true');
});

it('saves only the setting that changed, as a number', async () => {
  const save = drawn();
  await screen.findByText('1 to 50');

  press('Increase');
  press('Save');

  await waitFor(() => expect(save).toHaveBeenCalledWith(NOTES, { limit: 11 }));
});
