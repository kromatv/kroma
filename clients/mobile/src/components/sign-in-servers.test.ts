import { UserId } from '@kromatv/client/accounts';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./sign-in-hooks', () => ({ hostOf: (url: string) => url.replace('https://', '') }));

import {
  asRosterSays,
  foundRows,
  onSeveralServers,
  savedRows,
  serverName,
  serversToProbe,
  strangersIn,
} from './sign-in-servers';

const ATTIC = 'https://attic';
const CABIN = 'https://cabin';
const GARAGE = 'https://garage';

const profile = (id: string) => ({ id: UserId.parse(id), username: id, hasPin: false });
const account = (serverUrl: string, id: string) => ({
  serverUrl,
  accessToken: 'token',
  user: { ...profile(id), email: '', permissions: [] },
});
const saved = (url: string, name?: string) => ({ url, name, lastUsedAt: 0 });

describe('the servers to ask', () => {
  it('are those of the profiles, those saved and the one in use, each once and in order', () => {
    const known = {
      accounts: [account(GARAGE, 'u1'), account(GARAGE, 'u2')],
      servers: [saved(CABIN), saved(GARAGE)],
      serverUrl: ATTIC,
    };

    expect(serversToProbe(known)).toEqual([ATTIC, CABIN, GARAGE]);
  });

  it('are none on a phone that knows none', () => {
    expect(serversToProbe({ accounts: [], servers: [], serverUrl: null })).toEqual([]);
  });
});

describe('the name of a server', () => {
  it('is the one it gives itself, before the one saved', () => {
    const probes = { [ATTIC]: { online: true, name: 'Attic' } };

    expect(serverName(ATTIC, probes, [saved(ATTIC, 'Old name')])).toBe('Attic');
  });

  it('is the one saved for it while it has not answered', () => {
    expect(serverName(ATTIC, {}, [saved(CABIN, 'Cabin'), saved(ATTIC, 'Attic')])).toBe('Attic');
  });

  it('is its host when nothing names it', () => {
    expect(serverName(ATTIC, { [ATTIC]: { online: false } }, [])).toBe('attic');
  });
});

describe('profiles on several servers', () => {
  it('are told apart from profiles that share one', () => {
    expect(onSeveralServers([account(ATTIC, 'u1'), account(CABIN, 'u1')])).toBe(true);
    expect(onSeveralServers([account(ATTIC, 'u1'), account(ATTIC, 'u2')])).toBe(false);
    expect(onSeveralServers([])).toBe(false);
  });
});

describe('the saved servers', () => {
  it('are out of reach only once they failed to answer', () => {
    const probes = { [ATTIC]: { online: false }, [CABIN]: { online: true } };

    const rows = savedRows([saved(ATTIC, 'Attic'), saved(CABIN), saved(GARAGE)], probes);

    expect(rows).toEqual([
      { url: ATTIC, name: 'Attic', host: 'attic', offline: true },
      { url: CABIN, name: 'cabin', host: 'cabin', offline: false },
      { url: GARAGE, name: 'garage', host: 'garage', offline: false },
    ]);
  });
});

describe('the servers found nearby', () => {
  it('leave out the ones already saved', () => {
    const found = [{ url: ATTIC, name: 'Attic' }, { url: CABIN, name: 'Cabin' }, { url: GARAGE }];

    expect(foundRows(found, [saved(ATTIC)])).toEqual([
      { url: CABIN, name: 'Cabin', host: 'cabin' },
      { url: GARAGE, name: null, host: 'garage' },
    ]);
  });
});

describe('the profiles the phone does not remember', () => {
  it('leave out the ones remembered on that server, and only on that one', () => {
    const accounts = [account(ATTIC, 'u1'), account(CABIN, 'u2')];

    const strangers = strangersIn([profile('u1'), profile('u2')], { accounts, serverUrl: ATTIC });

    expect(strangers.map((stranger) => stranger.id)).toEqual(['u2']);
  });
});

describe('the PIN of a remembered profile', () => {
  const roster = [{ ...profile('u1'), hasPin: true }];

  it('is the one its server says it has', () => {
    const listed = asRosterSays(account(ATTIC, 'u1'), roster, ATTIC);

    expect(listed.user.hasPin).toBe(true);
  });

  it('is what the phone remembers while its server does not list it', () => {
    const remembered = account(ATTIC, 'u2');

    expect(asRosterSays(remembered, roster, ATTIC)).toBe(remembered);
  });

  it('is never read from the list of another server', () => {
    const remembered = account(CABIN, 'u1');

    expect(asRosterSays(remembered, roster, ATTIC)).toBe(remembered);
  });
});
