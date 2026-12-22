// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RecoverPanel } from './recover-panel.component';

const TOKEN = 'a'.repeat(43);
const KEY = 'KROMA-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE';

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

function answering(body: unknown, status = 200) {
  const fetched = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

function open(hash = '') {
  history.replaceState(null, '', `/plus/recover${hash}`);
  render(<RecoverPanel />);
}

const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await Promise.resolve();
  });
const askFor = async (email: string) => {
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: email } });
  await press('Send me the link');
};
const title = () => screen.getByRole('heading').textContent;

describe('RecoverPanel', () => {
  it('has a link sent to the address of the buyer, in the language of the page', async () => {
    const fetched = answering({}, 202);
    open();

    await askFor('jo@home.test');

    expect(title()).toBe('Check your inbox.');
    expect(fetched.mock.calls[0]).toEqual([
      'https://plus.kroma.tv/v1/recovery',
      expect.objectContaining({ body: '{"email":"jo@home.test","lang":"en"}' }),
    ]);
  });

  it('says that the link could not be asked for, and keeps the address', async () => {
    answering({}, 429);
    open();

    await askFor('jo@home.test');

    expect(screen.getByRole('alert').textContent).toMatch(/could not be asked for/);
    expect(screen.getByDisplayValue('jo@home.test')).toBeTruthy();
  });

  it('makes a key when it is pressed, and not when the link is opened', async () => {
    const fetched = answering({ key: KEY });
    open(`#${TOKEN}`);
    expect(fetched).not.toHaveBeenCalled();

    await press('Make a new key');

    expect(title()).toBe('Your new key is ready.');
    expect(screen.getByText(KEY)).toBeTruthy();
    expect(screen.getByText(/We cannot show it again/)).toBeTruthy();
    expect(fetched.mock.calls[0]).toEqual([
      'https://plus.kroma.tv/v1/recovery/key',
      expect.objectContaining({ body: JSON.stringify({ token: TOKEN }) }),
    ]);
  });

  it('offers another link when this one was used', async () => {
    answering({ error: 'spent' }, 404);
    open(`#${TOKEN}`);
    await press('Make a new key');
    expect(screen.getByText(/already used/)).toBeTruthy();

    await press('Send me another link');
    act(() => {
      dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(title()).toBe('Lost your licence key?');
  });

  it.each(['#plus=1', '#short', `#${TOKEN}x`])('asks for an address at %s', (hash) => {
    open(hash);

    expect(title()).toBe('Lost your licence key?');
  });
});
