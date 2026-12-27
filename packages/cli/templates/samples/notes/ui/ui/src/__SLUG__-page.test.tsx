import { moduleHost } from '__SDK__/testing';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import __PAGE__ from './__SLUG__-page';

const { render } = createInputTestHost();

it('sends the note a person writes', async () => {
  const host = moduleHost({
    'GET /notes': [],
    'POST /notes': { id: 1, author: 'ana', body: 'rewatch' },
  });
  const page = (
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <__PAGE__ />
    </KitProvider>
  );
  await act(async () => render(page, host));

  const body = screen.getByRole('textbox', { name: 'page.new' });
  fireEvent.change(body, { target: { value: 'rewatch' } });
  fireEvent.click(screen.getByRole('button', { name: 'page.add' }));

  await waitFor(() =>
    expect(host.requests).toContainEqual({ route: 'POST /notes', body: { body: 'rewatch' } }),
  );
});
