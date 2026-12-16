// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CodeEntry } from './code-entry.component';

const authorize = vi.hoisted(() => vi.fn());
vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ client: { accounts: { quickConnect: { authorize } } } }),
}));

const inputHost = createInputTestHost();

beforeEach(() => {
  inputHost.clearPressGuard();
  authorize.mockReset();
  authorize.mockResolvedValue(undefined);
});

afterEach(cleanup);

function show(initial: string) {
  return inputHost.render(
    <I18nProvider locale="en">
      <CodeEntry initial={initial} />
    </I18nProvider>,
  );
}

function authorizeButton() {
  return screen.getByRole('button', { name: 'Authorize' });
}

function type(container: HTMLElement, text: string) {
  const input = container.querySelector('input');
  if (!input) {
    throw new Error('no code field mounted');
  }
  fireEvent.change(input, { target: { value: text } });
}

async function showAndPress(initial: string) {
  show(initial);
  await act(async () => {});
  fireEvent.click(authorizeButton());
}

describe('the code form', () => {
  it('keeps the button off until four characters are typed', () => {
    show('AB');

    expect(authorizeButton().getAttribute('aria-disabled')).toBe('true');
  });

  it('waits for a press before sending a code that came in the link', async () => {
    show('AB12');

    await act(async () => {});

    expect(authorize).not.toHaveBeenCalled();
    expect(authorizeButton().getAttribute('aria-disabled')).not.toBe('true');
  });

  it('confirms once a full code is accepted', async () => {
    await showAndPress('AB12');

    expect(await screen.findByText('Device connected')).toBeTruthy();
    expect(authorize).toHaveBeenCalledWith('AB12');
  });

  it('sends a code the moment its last character is typed', async () => {
    const { container } = show('');

    type(container, '5678');

    expect(await screen.findByText('Device connected')).toBeTruthy();
    expect(authorize).toHaveBeenCalledWith('5678');
  });

  it('says the code is wrong when it is refused', async () => {
    authorize.mockRejectedValue(new Error('refused'));

    await showAndPress('AB12');

    expect(await screen.findByText(/Wrong or expired code/)).toBeTruthy();
  });

  it('sends the code again when the form is submitted after a refusal', async () => {
    authorize.mockRejectedValueOnce(new Error('refused'));
    await showAndPress('AB12');
    await screen.findByText(/Wrong or expired code/);

    fireEvent.submit(authorizeButton());

    await waitFor(() => expect(authorize).toHaveBeenCalledTimes(2));
  });

  it('sends the code again when the button is pressed after a refusal', async () => {
    authorize.mockRejectedValueOnce(new Error('refused'));
    await showAndPress('AB12');
    await screen.findByText(/Wrong or expired code/);
    await act(async () => {});

    fireEvent.click(authorizeButton());

    expect(await screen.findByText('Device connected')).toBeTruthy();
  });
});
