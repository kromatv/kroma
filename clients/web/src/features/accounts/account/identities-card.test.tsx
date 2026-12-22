// @vitest-environment jsdom
import { ProviderId } from '@kromatv/client/sso';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leaveOutcome, tabFlowStore, takeOutcome } from '#web/shared/lib/accounts/sso-flow';
import { pendingAnswer, press } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage } from '../accounts-stage.fixture';
import { IdentitiesCard } from './identities-card.component';

const IDENTITIES = '/api/auth/me/identities';
const P0 = ProviderId.parse('p0');

const KEYCLOAK = { id: 'p0', kind: 'oidc', label: 'Keycloak' };
const GOOGLE = { id: 'p1', kind: 'oidc', label: 'Google' };

const LINKED = {
  id: 'i1',
  provider: 'Keycloak',
  providerId: 'p0',
  name: 'ana@home.test',
  createdAt: '2026-01-01T00:00:00Z',
  lastUsed: null,
};

const TWO_HOURS_AGO = new Date(Date.now() - 2 * 3_600_000).toISOString();

const STARTED = { flowId: 'f1', secret: 's', authorizeUrl: '#at-provider', expiresInSec: 60 };

interface Server {
  methods?: object[];
  identities?: object[];
  link?: () => Response;
  unlink?: () => Response | Promise<Response>;
}

const asked = vi.fn<(request: string) => void>();

function serve({ methods = [KEYCLOAK], identities = [], link, unlink }: Server) {
  const answers: Record<string, () => Response | Promise<Response>> = {
    [`GET ${IDENTITIES}`]: () => Response.json(identities),
    'GET /api/auth/config': () =>
      Response.json({ publicUserList: true, hasAccounts: true, signIn: { methods } }),
    [`POST ${IDENTITIES}`]: link ?? (() => Response.json(STARTED)),
    [`DELETE ${IDENTITIES}/i1`]: unlink ?? (() => new Response(null, { status: 204 })),
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const request = `${init?.method ?? 'GET'} ${new URL(url).pathname}`;
    asked(request);
    return answers[request]?.() ?? new Response(null, { status: 404 });
  });
}

const refusal = (error: string) => () => Response.json({ error }, { status: 409 });

const reads = () => asked.mock.calls.filter(([request]) => request === `GET ${IDENTITIES}`);

beforeEach(() => sessionStorage.clear());

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('the sign-in providers of an account', () => {
  it('are not mentioned on a server that has none', async () => {
    serve({ methods: [{ id: 'password', kind: 'password' }] });

    await showPage(<IdentitiesCard />);
    await waitFor(() => expect(asked).toHaveBeenCalledWith('GET /api/auth/config'));

    expect(screen.queryByText('Sign-in providers')).toBeNull();
  });

  it('list the ones it signs in through, then the ones it could', async () => {
    serve({
      methods: [KEYCLOAK, GOOGLE],
      identities: [{ ...LINKED, lastUsed: TWO_HOURS_AGO }],
    });

    await showPage(<IdentitiesCard />);

    expect(await screen.findByText(/^ana@home\.test · 2.*ago$/)).toBeTruthy();
    expect(await screen.findByText('Google')).toBeTruthy();
    expect(screen.getAllByText('Keycloak')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Link' })).toHaveLength(1);
  });

  it('keep one from a provider the server has dropped', async () => {
    serve({ methods: [], identities: [{ ...LINKED, providerId: null }] });

    await showPage(<IdentitiesCard />);

    expect(await screen.findByText('ana@home.test · Never used')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Link' })).toBeNull();
  });
});

describe('linking a provider', () => {
  it('leaves for it, to come back to the security section', async () => {
    serve({});
    await showPage(<IdentitiesCard />);
    await screen.findByText('Not linked to this account');

    await press('Link');

    await waitFor(() => expect(window.location.hash).toBe('#at-provider'));
    expect(tabFlowStore.load('f1')).toMatchObject({
      purpose: 'link',
      provider: 'p0',
      returnTo: '/account?section=security',
    });
    expect(screen.getByRole('button', { name: 'Link' }).getAttribute('aria-busy')).toBe('true');
  });

  it.each([
    { name: 'in general words', link: () => new Response(null, { status: 500 }) },
    { name: 'in its own', link: refusal('Too many sign-ins in progress') },
  ])('says it could not start $name', async ({ link }) => {
    serve({ link });
    await showPage(<IdentitiesCard />);
    await screen.findByText('Not linked to this account');

    await press('Link');

    expect(
      await screen.findByText(/^(Could not start linking Keycloak|Too many sign-ins in progress)$/),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Link' }).getAttribute('aria-busy')).not.toBe('true');
  });

  it('says why a provider the person came back from was not linked, once', async () => {
    leaveOutcome({
      purpose: 'link',
      provider: P0,
      result: { status: 'refused', reason: 'linkedElsewhere' },
    });
    serve({});

    await showPage(<IdentitiesCard />);

    expect(
      await screen.findByText(
        'This sign-in with your provider already belongs to another account on KROMA.',
      ),
    ).toBeTruthy();
    expect(takeOutcome('link')).toBeNull();
  });

  it('says nothing of one that was linked', async () => {
    leaveOutcome({ purpose: 'link', provider: P0, result: { status: 'linked' } });
    serve({ identities: [LINKED] });

    await showPage(<IdentitiesCard />);
    await screen.findByText('ana@home.test · Never used');

    expect(screen.queryByText(/expired|could not/i)).toBeNull();
  });
});

describe('unlinking a provider', () => {
  it('reads the list again once the server has done it', async () => {
    serve({ identities: [LINKED] });
    await showPage(<IdentitiesCard />);
    await screen.findByText('ana@home.test · Never used');

    await press('Unlink');

    await waitFor(() => expect(asked).toHaveBeenCalledWith(`DELETE ${IDENTITIES}/i1`));
    await waitFor(() => expect(reads()).toHaveLength(2));
  });

  it('holds its button until the server has answered', async () => {
    const gone = pendingAnswer<Response>();
    serve({ identities: [LINKED], unlink: () => gone.promise });
    await showPage(<IdentitiesCard />);
    await screen.findByText('ana@home.test · Never used');

    await press('Unlink');

    expect(screen.getByRole('button', { name: 'Saving…' }).getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Unlink' })).toBeNull();

    gone.answer(new Response(null, { status: 204 }));

    expect(
      (await screen.findByRole('button', { name: 'Unlink' })).getAttribute('aria-busy'),
    ).not.toBe('true');
  });

  it('says why when it is the last way in, then forgets it once another try works', async () => {
    const unlink = vi
      .fn(() => new Response(null, { status: 204 }))
      .mockImplementationOnce(refusal('This is your only way to sign in'));
    serve({ identities: [LINKED], unlink });
    await showPage(<IdentitiesCard />);
    await screen.findByText('ana@home.test · Never used');

    await press('Unlink');

    expect(await screen.findByText('This is your only way to sign in')).toBeTruthy();
    expect(reads()).toHaveLength(1);

    await press('Unlink');

    await waitFor(() => expect(screen.queryByText('This is your only way to sign in')).toBeNull());
  });

  it('says so in general words when the server gives none', async () => {
    serve({ identities: [LINKED], unlink: () => new Response(null, { status: 500 }) });
    await showPage(<IdentitiesCard />);
    await screen.findByText('ana@home.test · Never used');

    await press('Unlink');

    expect(await screen.findByText('Could not unlink this sign-in')).toBeTruthy();
  });
});
