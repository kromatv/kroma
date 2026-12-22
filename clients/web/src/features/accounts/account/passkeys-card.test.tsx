// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingAnswer, press } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage, withPasskeys } from '../accounts-stage.fixture';
import { PasskeysCard } from './passkeys-card.component';

const PASSKEYS = '/api/auth/me/passkeys';
const PHONE = { id: 'k1', name: 'Phone', createdAt: '2026-01-01T00:00:00Z', lastUsed: null };
const TWO_HOURS_AGO = new Date(Date.now() - 2 * 3_600_000).toISOString();
const CHALLENGE = { challenge: 'AQID', user: { id: 'BAUG', name: 'ana' } };

const create = vi.fn();
const asked = vi.fn<(request: string, body?: unknown) => void>();

const attested = {
  id: 'new-key',
  type: 'public-key',
  rawId: new Uint8Array([1]).buffer,
  response: {
    attestationObject: new Uint8Array([2]).buffer,
    clientDataJSON: new Uint8Array([3]).buffer,
  },
  getClientExtensionResults: () => ({}),
};

interface Server {
  keys?: object[];
  finish?: () => Response;
  drop?: () => Promise<Response>;
}

const dropped = async () => new Response(null, { status: 204 });

function serve({ keys = [], finish, drop = dropped }: Server = {}) {
  const answers: Record<string, () => Response | Promise<Response>> = {
    [`GET ${PASSKEYS}`]: () => Response.json(keys),
    [`POST ${PASSKEYS}/register/start`]: () =>
      Response.json({ ceremonyId: 'c1', options: { publicKey: CHALLENGE } }),
    [`POST ${PASSKEYS}/register/finish`]: finish ?? (() => Response.json(PHONE)),
    [`DELETE ${PASSKEYS}/k1`]: drop,
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const request = `${init?.method ?? 'GET'} ${new URL(url).pathname}`;
    asked(request, typeof init?.body === 'string' ? JSON.parse(init.body) : undefined);
    return answers[request]?.() ?? new Response(null, { status: 404 });
  });
}

const reads = () => asked.mock.calls.filter(([request]) => request === `GET ${PASSKEYS}`);

const busy = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-busy');

beforeEach(() => {
  withPasskeys({ create });
  create.mockResolvedValue(attested);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('the passkeys of an account', () => {
  it('cannot be added over plain http, which is said in place of the button', async () => {
    vi.stubGlobal('isSecureContext', false);
    serve();

    await showPage(<PasskeysCard />);

    expect(screen.getByText(/need a secure \(HTTPS\) connection/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a key' })).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });

  it('are none yet on a new account', async () => {
    serve();

    await showPage(<PasskeysCard />);

    expect(screen.getByText('No passkey registered yet.')).toBeTruthy();
  });

  it('are listed with when each was last used', async () => {
    serve({ keys: [PHONE, { ...PHONE, id: 'k2', name: 'Laptop', lastUsed: TWO_HOURS_AGO }] });

    await showPage(<PasskeysCard />);

    expect(await screen.findByText('Phone')).toBeTruthy();
    expect(screen.getByText('Never used')).toBeTruthy();
    expect(screen.getByText('Laptop')).toBeTruthy();
    expect(screen.getByText(/^2.*ago$/)).toBeTruthy();
    expect(screen.queryByText('No passkey registered yet.')).toBeNull();
  });

  it('are read again once one is deleted', async () => {
    serve({ keys: [PHONE] });
    await showPage(<PasskeysCard />);
    await screen.findByText('Phone');

    await press('Delete');

    await waitFor(() => expect(asked).toHaveBeenCalledWith(`DELETE ${PASSKEYS}/k1`, undefined));
    await waitFor(() => expect(reads()).toHaveLength(2));
  });

  it('hold their button while one is being deleted, and only then', async () => {
    const gone = pendingAnswer<Response>();
    serve({ keys: [PHONE], drop: () => gone.promise });
    await showPage(<PasskeysCard />);
    await screen.findByText('Phone');

    await press('Delete');

    expect(busy('Saving…')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();

    gone.answer(await dropped());

    await waitFor(() => expect(busy('Delete')).not.toBe('true'));
  });
});

describe('a passkey the server will not delete', () => {
  it.each([
    { name: 'in its own words', body: { error: 'This is your last key' } },
    { name: 'in general words', body: {} },
  ])('stays listed, and says why $name', async ({ body }) => {
    serve({ keys: [PHONE], drop: async () => Response.json(body, { status: 409 }) });
    await showPage(<PasskeysCard />);
    await screen.findByText('Phone');

    await press('Delete');

    expect(await screen.findByText(body.error ?? "Couldn't delete")).toBeTruthy();
    expect(screen.getByText('Phone')).toBeTruthy();
    expect(busy('Delete')).not.toBe('true');
    expect(reads()).toHaveLength(1);
  });
});

describe('adding a passkey', () => {
  it('names it after this device, then reads the list again', async () => {
    serve();
    await showPage(<PasskeysCard />);

    await press('Add a key');

    await waitFor(() => expect(reads()).toHaveLength(2));
    expect(asked).toHaveBeenCalledWith(
      `POST ${PASSKEYS}/register/finish`,
      expect.objectContaining({
        ceremonyId: 'c1',
        name: expect.stringContaining('Chrome'),
        credential: expect.objectContaining({ id: 'new-key' }),
      }),
    );
  });

  it('is busy while the browser asks for the key', async () => {
    create.mockReturnValue(new Promise(() => undefined));
    serve();
    await showPage(<PasskeysCard />);

    await press('Add a key');

    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeTruthy();
  });

  it.each(['NotAllowedError', 'AbortError'])(
    'says nothing when the prompt is closed with %s',
    async (name) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      create.mockRejectedValue(new DOMException('closed', name));
      serve();
      await showPage(<PasskeysCard />);

      await press('Add a key');
      await waitFor(() => expect(create).toHaveBeenCalledTimes(1));

      expect(await screen.findByRole('button', { name: 'Add a key' })).toBeTruthy();
      expect(screen.queryByText(/Couldn't add the passkey/)).toBeNull();
      expect(log).not.toHaveBeenCalled();
    },
  );

  it('names the reason the browser gives, and logs it', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const refused = new DOMException('bad rp id', 'SecurityError');
    create.mockRejectedValue(refused);
    serve();
    await showPage(<PasskeysCard />);

    await press('Add a key');

    expect(await screen.findByText("Couldn't add the passkey (SecurityError)")).toBeTruthy();
    expect(log).toHaveBeenCalledExactlyOnceWith('passkey registration failed', refused);
  });

  it('gives the reason of the server when it refuses the key', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    serve({ finish: () => Response.json({ error: 'This key is known' }, { status: 409 }) });
    await showPage(<PasskeysCard />);

    await press('Add a key');

    expect(await screen.findByText('This key is known')).toBeTruthy();
  });
});
