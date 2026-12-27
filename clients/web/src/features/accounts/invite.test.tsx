import { KromaApiError } from '@kromatv/client';
import { type Invite, InviteToken, type InviteCreated } from '@kromatv/client/accounts';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingAnswer, press } from '#web/shared/lib/providers/page-stage.fixture';
import { remembered, showPage } from './accounts-stage.fixture';
import { InvitePage } from './invite.component';

const DAY_SECONDS = 86_400;
const NOW = Date.parse('2026-12-01T12:00:00Z');
const now = NOW / 1000;

const invites = vi.fn();
const createInvite = vi.fn();
const revokeInvite = vi.fn();
const writeText = vi.fn();

function invite(over: Partial<Invite> = {}): Invite {
  return {
    token: InviteToken.parse('i1'),
    permissions: ['playback'],
    createdAt: '2026-11-30T00:00:00Z',
    expiresAt: now + 3 * DAY_SECONDS,
    used: false,
    ...over,
  };
}

function created(url: string | null): InviteCreated {
  return {
    token: InviteToken.parse('new'),
    permissions: ['playback'],
    expiresAt: now + 7 * DAY_SECONDS,
    url,
  };
}

function open(permissions = ['users.manage']) {
  return showPage(<InvitePage />, {
    client: { accounts: { invites, createInvite, revokeInvite } },
    auth: { user: remembered('ana', permissions).user },
  });
}

async function openList() {
  await open();
  await screen.findByText('Pending invitations');
}

const link = () => screen.getByRole('textbox', { name: 'Invitation link' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  vi.stubGlobal('navigator', { userAgent: 'test', clipboard: { writeText } });
  invites.mockResolvedValue([]);
  createInvite.mockResolvedValue(created('https://home.test/join?invite=new'));
  revokeInvite.mockResolvedValue(undefined);
  writeText.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.resetAllMocks();
});

describe('who may invite', () => {
  it('turns away a person who does not manage users, and asks the server nothing', async () => {
    await open(['playback']);

    expect(screen.getByText("You don't have permission to manage users.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Create invitation link' })).toBeNull();
    expect(invites).not.toHaveBeenCalled();
  });

  it('turns away a visitor with no session', async () => {
    await showPage(<InvitePage />, { client: { accounts: { invites } } });

    expect(screen.getByText("You don't have permission to manage users.")).toBeTruthy();
  });
});

describe('making an invitation', () => {
  it('asks for playback and a week unless told otherwise, and shows the link the server made', async () => {
    await open();

    await press('Create invitation link');

    expect(createInvite).toHaveBeenCalledExactlyOnceWith({
      permissions: ['playback'],
      expiresInDays: 7,
    });
    expect(link()).toHaveProperty('value', 'https://open.kroma.tv/#home.test/join?invite=new');
    expect(screen.getByText('Expires on 12/8/2026')).toBeTruthy();
  });

  it('asks for the permissions and the days picked', async () => {
    await open();
    await press('Requests', 'checkbox');
    await press('30 days', 'radio');

    await press('Create invitation link');

    expect(createInvite).toHaveBeenCalledExactlyOnceWith({
      permissions: ['playback', 'requests.create'],
      expiresInDays: 30,
    });
  });

  it('cannot make one that allows nothing', async () => {
    await open();
    await press('Playback', 'checkbox');

    await press('Create invitation link');

    expect(createInvite).not.toHaveBeenCalled();
  });

  it('points at the join page of this address when the server makes no link', async () => {
    createInvite.mockResolvedValue(created(null));
    await open();

    await press('Create invitation link');

    expect(link()).toHaveProperty(
      'value',
      'https://open.kroma.tv/#http://localhost/join?invite=new',
    );
  });

  it('is busy until the server answers, then lists the new invitation', async () => {
    const answer = pendingAnswer<InviteCreated>();
    createInvite.mockReturnValue(answer.promise);
    await open();
    invites.mockResolvedValue([invite()]);

    await press('Create invitation link');

    expect(screen.getByRole('button', { name: 'Creating…' })).toBeTruthy();

    await act(async () => answer.answer(created(null)));

    expect(screen.getByRole('button', { name: 'Create invitation link' })).toBeTruthy();
    expect(await screen.findByText('3 days left')).toBeTruthy();
  });

  it('says what went wrong, and takes the last link away', async () => {
    await open();
    await press('Create invitation link');
    createInvite.mockRejectedValue(new KromaApiError(500, 'POST /invites failed (500)'));

    await press('Create invitation link');

    expect(screen.getByText('POST /invites failed (500)')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();

    createInvite.mockResolvedValue(created(null));
    await press('Create invitation link');

    expect(screen.queryByText('POST /invites failed (500)')).toBeNull();
  });

  it('says so in general words when what was thrown is no error', async () => {
    createInvite.mockRejectedValue('nope');
    await open();

    await press('Create invitation link');

    expect(screen.queryByText('nope')).toBeNull();
    expect(
      screen.getByText('The server hit an unexpected error. Try again in a moment.'),
    ).toBeTruthy();
  });
});

describe('copying a link', () => {
  it('says it is copied for a moment', async () => {
    vi.useFakeTimers({ now: NOW });
    await open();
    await press('Create invitation link');

    await press('Copy');

    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      'https://open.kroma.tv/#home.test/join?invite=new',
    );
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();

    await act(async () => vi.advanceTimersByTime(1499));
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();

    await act(async () => vi.advanceTimersByTime(1));
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
  });

  it('claims nothing when the browser refuses the clipboard', async () => {
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    await open();
    await press('Create invitation link');

    await press('Copy');

    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
  });
});

describe('copying a link on a page served over plain http', () => {
  const execCommand = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('navigator', { userAgent: 'test' });
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
  });

  afterEach(() => {
    Reflect.deleteProperty(document, 'execCommand');
  });

  it('copies through the selection, and says so', async () => {
    execCommand.mockReturnValue(true);
    await open();
    await press('Create invitation link');

    await press('Copy');

    expect(execCommand).toHaveBeenCalledExactlyOnceWith('copy');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();
  });
});

describe('the invitations that wait', () => {
  it('says there are none', async () => {
    await openList();

    expect(screen.getByText('No pending invitations')).toBeTruthy();
  });

  it('shows no list at all while the server has not answered', async () => {
    invites.mockReturnValue(pendingAnswer<Invite[]>().promise);

    await open();

    expect(screen.queryByText('Pending invitations')).toBeNull();
    expect(screen.queryByText('No pending invitations')).toBeNull();
    expect(screen.queryByText('This could not be loaded')).toBeNull();
  });

  it('says why the server did not list them', async () => {
    invites.mockRejectedValue(new KromaApiError(500, 'broken', { error: 'The disk is full' }));

    await open();

    expect(await screen.findByText('The disk is full')).toBeTruthy();
    expect(screen.queryByText('No pending invitations')).toBeNull();
  });

  it('says what each allows, when it lapses and who made it', async () => {
    invites.mockResolvedValue([
      invite({ permissions: ['requests.create', 'playback'], createdBy: 'Max' }),
      invite({ token: InviteToken.parse('i2'), permissions: [], expiresAt: now + DAY_SECONDS }),
    ]);

    await openList();

    expect(screen.getByText('Playback · Requests')).toBeTruthy();
    expect(screen.getByText('Expires on 12/4/2026 · Created by Max')).toBeTruthy();
    expect(screen.getByText('3 days left')).toBeTruthy();
    expect(screen.getByText('Expires on 12/2/2026')).toBeTruthy();
    expect(screen.getByText('1 day left')).toBeTruthy();
  });

  it('counts no day left for one that lapsed since', async () => {
    invites.mockResolvedValue([invite({ expiresAt: now - DAY_SECONDS })]);

    await openList();

    expect(screen.getByText('0 days left')).toBeTruthy();
  });

  it('copies the join link of one', async () => {
    invites.mockResolvedValue([invite()]);
    await openList();

    await press('Copy');

    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      'https://open.kroma.tv/#http://localhost/join?invite=i1',
    );
    expect(screen.getByRole('button', { name: 'Link copied' })).toBeTruthy();
  });

  it('revokes one after asking, then reads the list again', async () => {
    invites.mockResolvedValueOnce([invite()]).mockResolvedValueOnce([]);
    await openList();

    await press('Revoke');
    expect(screen.getByText('This invitation link will stop working immediately.')).toBeTruthy();
    expect(revokeInvite).not.toHaveBeenCalled();

    await press('Revoke');

    await waitFor(() => expect(revokeInvite).toHaveBeenCalledExactlyOnceWith('i1'));
    expect(await screen.findByText('No pending invitations')).toBeTruthy();
  });

  it.each([
    { name: 'in its own words', body: { error: 'Someone used it' }, said: 'Someone used it' },
    {
      name: 'in general words',
      body: undefined,
      said: 'The server hit an unexpected error. Try again in a moment.',
    },
  ])('says $name why the server would not revoke one', async ({ body, said }) => {
    invites.mockResolvedValue([invite()]);
    revokeInvite.mockRejectedValue(new KromaApiError(409, 'DELETE /invites failed (409)', body));
    await openList();
    await press('Revoke');

    await press('Revoke');

    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revoke' }).getAttribute('aria-busy')).not.toBe(
      'true',
    );
    expect(screen.getByText('3 days left')).toBeTruthy();
  });

  it('keeps one when the person changes their mind', async () => {
    invites.mockResolvedValue([invite()]);
    await openList();
    await press('Revoke');

    await press('Cancel');

    expect(revokeInvite).not.toHaveBeenCalled();
    expect(screen.getByText('3 days left')).toBeTruthy();
  });
});
