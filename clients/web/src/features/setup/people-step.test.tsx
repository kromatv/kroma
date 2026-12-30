import { KromaApiError } from '@kromatv/client';
import { Invite, type Permission } from '@kromatv/client/accounts';
import { appLink } from '@kromatv/site-meta';
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PeopleStep } from './people-step.component';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { canPress, OWNER, press, settle, showStep } from './setup-screen.fixture';

const INVITE = 'Create an invitation link';
const MORE = 'More actions';
const LINK = 'http://localhost/join?invite=t1';
const UNEXPECTED = 'The server hit an unexpected error. Try again in a moment.';

const accounts = {
  invites: vi.fn(),
  createInvite: vi.fn(),
  revokeInvite: vi.fn(),
  mailInvite: vi.fn(),
};
const moves = { onBack: vi.fn(), onContinue: vi.fn() };
const writeText = vi.fn();

function invitation(token: string, permissions: Permission[] = ['playback']) {
  return Invite.parse({
    token,
    permissions,
    createdAt: '2026-11-01T10:00:00Z',
    expiresAt: 1_800_000_000,
    used: false,
  });
}

function show() {
  return showStep(<PeopleStep {...moves} />, { server: { accounts }, auth: { user: OWNER } });
}

async function pickFromMenu(name: string) {
  await press(MORE);
  await press(name, 'menuitem');
}

const boxes = () => screen.getAllByRole('checkbox');
const ticked = () => boxes().filter((box) => box.getAttribute('aria-checked') === 'true');

beforeEach(() => {
  vi.resetAllMocks();
  accounts.invites.mockResolvedValue([invitation('t1')]);
  accounts.createInvite.mockResolvedValue({
    token: 't2',
    permissions: ['playback'],
    expiresAt: 1_800_000_000,
    url: 'https://kroma.test/join/t2',
  });
  accounts.revokeInvite.mockResolvedValue(undefined);
  accounts.mailInvite.mockResolvedValue({ delivered: 'smtp' });
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
  Reflect.deleteProperty(document, 'execCommand');
});

describe('the people step', () => {
  it('asks who else watches, and lists no invitation before there is one', async () => {
    accounts.invites.mockResolvedValue([]);

    await show();

    expect(screen.getByRole('heading', { name: 'Who else watches here?' })).toBeTruthy();
    expect(
      screen.getByText('Create a link for each person. They choose their own password.'),
    ).toBeTruthy();
    expect(screen.getByText('By default, an invited person can only watch')).toBeTruthy();
    expect(screen.queryByRole('button', { name: MORE })).toBeNull();
  });

  it('goes on and back', async () => {
    await show();

    await press('Continue');
    await press('Back');

    expect(moves.onContinue).toHaveBeenCalledTimes(1);
    expect(moves.onBack).toHaveBeenCalledTimes(1);
  });

  it('creates an invitation with the default rights, and shows its link', async () => {
    accounts.invites.mockResolvedValueOnce([]).mockResolvedValue([invitation('t2')]);
    await show();

    await press(INVITE);

    expect(accounts.createInvite).toHaveBeenCalledExactlyOnceWith({ permissions: undefined });
    expect(screen.getByText(appLink('https://kroma.test/join/t2'))).toBeTruthy();
  });

  it('waits for the server before it creates another', async () => {
    accounts.createInvite.mockReturnValue(pendingAnswer().promise);
    await show();

    await press(INVITE);

    expect(screen.getByRole('button', { name: INVITE }).getAttribute('aria-busy')).toBe('true');
  });
});

describe('an invitation the server refuses', () => {
  it.each([
    { name: 'in its own words', body: { error: 'Too many invitations' } },
    { name: 'in general words', body: {} },
  ])('is not created, and the step says why $name', async ({ body }) => {
    accounts.createInvite.mockRejectedValueOnce(new KromaApiError(429, 'failed (429)', body));
    await show();

    await press(INVITE);

    const said = body.error ?? UNEXPECTED;
    expect(screen.getByText(said)).toBeTruthy();
    expect(screen.getByRole('button', { name: INVITE }).getAttribute('aria-busy')).not.toBe('true');

    await press(INVITE);

    expect(screen.queryByText(said)).toBeNull();
  });
});

describe('an open invitation', () => {
  it('reads as what its account may do, in the order the rights have, and its link', async () => {
    accounts.invites.mockResolvedValue([invitation('t1', ['requests.create', 'playback'])]);

    await show();

    expect(screen.getByText('Playback · Requests')).toBeTruthy();
    expect(screen.getByText(LINK)).toBeTruthy();
  });

  it('gives its link to the clipboard', async () => {
    await show();

    await press('Copy the link');

    expect(writeText).toHaveBeenCalledExactlyOnceWith(LINK);
  });

  it('gives its link over plain http, where the page has no clipboard', async () => {
    const execCommand = vi.fn(() => true);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
    await show();

    await press('Copy the link');

    expect(execCommand).toHaveBeenCalledExactlyOnceWith('copy');
    expect(screen.queryByText("Couldn't copy")).toBeNull();
  });

  it('says so when the browser will not copy its link', async () => {
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    await show();

    await press('Copy the link');

    expect(screen.getByText("Couldn't copy")).toBeTruthy();
  });

  it('is deleted from its menu', async () => {
    accounts.invites
      .mockResolvedValueOnce([invitation('t1'), invitation('t2')])
      .mockResolvedValue([invitation('t1')]);
    await show();

    await pickFromMenu('Delete the invitation');

    expect(accounts.revokeInvite).toHaveBeenCalledExactlyOnceWith('t2');
    expect(screen.getAllByRole('button', { name: MORE })).toHaveLength(1);
  });

  it('is sent by the server to the address the owner types', async () => {
    await show();
    await pickFromMenu('Send by e-mail');
    const dialog = within(screen.getByRole('dialog'));

    fireEvent.change(dialog.getByLabelText('E-mail address'), {
      target: { value: 'lea@kroma.tv' },
    });
    await press('Send');

    expect(screen.getByText('Invitation sent to lea@kroma.tv.')).toBeTruthy();
    expect(accounts.mailInvite).toHaveBeenCalledWith('t1', { to: 'lea@kroma.tv', locale: 'en' });

    await press('Close');

    expect(screen.queryByText('Invitation sent to lea@kroma.tv.')).toBeNull();
  });
});

describe('the rights of an invitation', () => {
  beforeEach(async () => {
    accounts.invites.mockResolvedValue([invitation('t1', ['playback', 'requests.create'])]);
    await show();
    await pickFromMenu('Change the rights');
  });

  it('open on the ones it has', () => {
    expect(
      screen.getByText('New rights make a new link. The old link stops working.'),
    ).toBeTruthy();
    expect(boxes()).toHaveLength(8);
    expect(ticked().map((box) => box.getAttribute('aria-label'))).toEqual(['Playback', 'Requests']);
  });

  it('change with a new invitation, and the old one stops working', async () => {
    await press('Requests', 'checkbox');
    await press('Library', 'checkbox');

    await press('Save');
    await settle();

    expect(accounts.revokeInvite).toHaveBeenCalledExactlyOnceWith('t1');
    expect(accounts.createInvite).toHaveBeenCalledExactlyOnceWith({
      permissions: ['playback', 'library.manage'],
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stay as they are when the server refuses, and the step says why', async () => {
    accounts.revokeInvite.mockRejectedValue(new Error('offline'));

    await press('Save');
    await settle();

    expect(screen.getByText(UNEXPECTED)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Playback · Requests')).toBeTruthy();
    expect(accounts.createInvite).not.toHaveBeenCalled();
  });

  it('cannot be none at all', async () => {
    await press('Playback', 'checkbox');
    await press('Requests', 'checkbox');

    await press('Save');

    expect(canPress('Save')).toBe(false);
    expect(accounts.revokeInvite).not.toHaveBeenCalled();
  });

  it('stay as they are when the owner cancels', async () => {
    await press('Playback', 'checkbox');

    await press('Cancel');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(accounts.revokeInvite).not.toHaveBeenCalled();
    expect(accounts.createInvite).not.toHaveBeenCalled();
  });
});

describe('the invitations the server did not list', () => {
  it('are not left out without a word', async () => {
    accounts.invites.mockRejectedValue(
      new KromaApiError(500, 'broken', { error: 'The disk is full' }),
    );

    await show();

    expect(await screen.findByText('The disk is full')).toBeTruthy();
    expect(canPress(INVITE)).toBe(true);
  });
});
