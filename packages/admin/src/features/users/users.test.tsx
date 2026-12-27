import { type Permission, User } from '@kromatv/client/accounts';
import type { AdminUser } from '@kromatv/client/admin';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LinkHandOver } from '#admin/shared/platform/admin-platform';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { ConsoleModalHosts } from '#admin/app/console-provider.component';
import { UsersScreen } from '#admin/features/users/users.component';
import { member } from '#admin/features/users/users.fixture';

const inputHost = createInputTestHost();

const signedIn = (permissions: readonly Permission[]) =>
  User.parse({
    id: 'u0',
    email: 'owner@example.test',
    username: 'maxime',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });

const OWNER = member({ id: 'u0', username: 'maxime', role: 'admin.roleOwner', online: true });
const LEA = member({ id: 'u1', username: 'lea', libraries: [], lastSeen: '2026-12-01T10:00:00Z' });
const NOA = {
  id: 'j1',
  username: 'noa',
  email: 'noa@example.test',
  name: 'Noa',
  provider: 'Google',
  createdAt: 1_765_000_000,
};
const SAM = { ...NOA, id: 'j2', username: 'sam', email: 'sam@example.test', name: null };
const INVITE = {
  token: 'tok-1',
  permissions: ['playback'],
  createdAt: '2026-11-01T10:00:00Z',
  expiresAt: 1_800_000_000,
  used: false,
};

const NOBODY_ASKING = { waiting: [], declined: [] };

const KEYBOARD = { entry: { physicalKeyboard: true } };

interface Server {
  users?: readonly AdminUser[];
  answers?: Readonly<Record<string, unknown>>;
  permissions?: readonly Permission[];
  handOver?: LinkHandOver['kind'];
}

function people({
  users = [OWNER, LEA],
  answers = {},
  permissions = ['users.manage'],
  handOver,
}: Server = {}) {
  const heard: string[] = [];
  const handed: string[] = [];
  const client = answeringClient(
    {
      '/admin/users': { users, libraryCount: 2 },
      'GET /invites': [INVITE],
      '/admin/join-requests': { waiting: [NOA], declined: [SAM] },
      '/admin/libraries': { libraries: [] },
      ...answers,
    },
    heard,
  );
  inputHost.render(
    <ConsoleStage client={client} user={signedIn(permissions)} handed={handed} handOver={handOver}>
      <KitProvider config={KEYBOARD}>
        <UsersScreen />
        <ConsoleModalHosts />
      </KitProvider>
    </ConsoleStage>,
  );
  return { heard, handed };
}

function tap(element: Element | undefined) {
  if (element) {
    fireEvent.click(element);
  }
}

function press(name: string | RegExp) {
  tap(screen.getAllByRole('button', { name }).at(-1));
}

async function editing(name: string) {
  tap(await screen.findByText(name));
  return screen.findByText(`Edit ${name}`);
}

async function inviting() {
  await screen.findByText('lea');
  tap(screen.getAllByRole('button', { name: 'Invite a user' })[0]);
  await screen.findByRole('button', { name: 'Create link' });
  press('Create link');
}

const FIGURES = 3;

function figures() {
  measureEveryBox(document);
  let row: Element | null = screen.getByText('pending');
  while (row && row.children.length !== FIGURES) {
    row = row.parentElement;
  }
  return Array.from(row?.children ?? [], (figure) => figure.textContent);
}

const MINTED = { 'POST /invites': { ...INVITE, token: 'tok-2', url: null } };

describe('the members of a server', () => {
  it('lists each account with its role, what it sees and when it was last there', async () => {
    windowWidth(1200);
    people();

    expect(await screen.findByText('lea')).toBeTruthy();
    expect(screen.getByText('Owner')).toBeTruthy();
    expect(screen.getByText('Member')).toBeTruthy();
    expect(screen.getByText('All libraries')).toBeTruthy();
    expect(screen.getByText('No library')).toBeTruthy();
  });

  it('keeps the name and the role on a phone, and opens a member from its row', async () => {
    windowWidth(390);
    people();

    expect(await screen.findByText('lea')).toBeTruthy();
    expect(screen.getByText(/^Owner ·/).textContent).toBe('Owner · Online');
    expect(screen.getByText(/^Member · No library ·/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(await editing('lea')).toBeTruthy();
  });

  it('keeps inviting one press away on a phone and the Kids profile in the more menu', async () => {
    windowWidth(390);
    people();
    await screen.findByText('lea');

    expect(screen.queryByRole('button', { name: 'Add a Kids profile' })).toBeNull();
    tap(screen.getByRole('button', { name: 'More actions' }));

    expect(screen.getByRole('menuitem', { name: 'Add a Kids profile' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Invite a user' }).length).toBeGreaterThan(0);
  });

  it('counts the accounts, who is online now and the invitations still open', async () => {
    windowWidth(1200);
    people();
    await screen.findByText('lea');

    expect(figures()).toEqual(['Users2', 'Online1', 'Invitations1pending']);
  });

  it('says so when the server has nobody yet, with one button to invite somebody', async () => {
    people({ users: [] });

    expect(await screen.findByText('No users yet.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Invite a user' })).toHaveLength(1);
  });

  it('shows nothing of the page to an account that may not manage users', () => {
    const { heard } = people({ permissions: ['reports.manage'] });

    expect(screen.queryByText('Members & sharing')).toBeNull();
    expect(heard).toEqual([]);
  });
});

describe('a member opened for editing', () => {
  it('saves the new name', async () => {
    const { heard } = people({ answers: { 'PATCH /admin/users/u1': {} } });
    await editing('lea');

    fireEvent.change(screen.getByDisplayValue('lea'), { target: { value: 'Léa' } });
    press('Save');

    await waitFor(() => expect(heard).toContain('PATCH /admin/users/u1'));
  });

  it('deletes the account once the owner confirms it', async () => {
    const { heard } = people({ answers: { 'DELETE /admin/users/u1': {} } });
    await editing('lea');

    press('Delete account');
    await screen.findByText("Delete lea's account?");
    press('Delete');

    await waitFor(() => expect(heard).toContain('DELETE /admin/users/u1'));
  });

  it('keeps the account when the owner thinks better of it', async () => {
    const { heard } = people();
    await editing('lea');

    press('Delete account');
    await screen.findByText("Delete lea's account?");
    press('Cancel');

    await waitFor(() => expect(screen.queryByText("Delete lea's account?")).toBeNull());
    expect(heard).not.toContain('DELETE /admin/users/u1');
  });
});

describe('an invitation link', () => {
  it('is made on the server and handed over from its field', async () => {
    const { heard, handed } = people({ answers: MINTED });
    await inviting();

    await screen.findByDisplayValue('https://open.kroma.tv/#http://kroma.test/join?invite=tok-2');
    press('Copy');

    expect(heard).toContain('POST /invites');
    await waitFor(() =>
      expect(handed).toEqual(['https://open.kroma.tv/#http://kroma.test/join?invite=tok-2']),
    );
  });

  it('goes to the share sheet on a phone', async () => {
    people({ answers: MINTED, handOver: 'share' });
    await inviting();

    expect(await screen.findByRole('button', { name: 'Share' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
  });
});

const REFUSED = Response.json({ error: 'The disk is full' }, { status: 500 });

describe('a list of the page that cannot be read', () => {
  it('says why the invitations are missing and counts none', async () => {
    windowWidth(1200);
    people({ answers: { 'GET /invites': REFUSED, '/admin/join-requests': NOBODY_ASKING } });

    expect(await screen.findByText('Pending invitations')).toBeTruthy();
    expect(screen.getByText('The disk is full')).toBeTruthy();
    expect(figures()).toEqual(['Users2', 'Online1', 'Invitations–pending']);
  });

  it('says why the people asking to join are missing', async () => {
    people({ answers: { '/admin/join-requests': REFUSED } });

    expect(await screen.findByText('The disk is full')).toBeTruthy();
    expect(screen.queryByText(/Noa/)).toBeNull();
  });

  it('counts nobody while the members are missing', async () => {
    windowWidth(1200);
    people({ answers: { '/admin/users': REFUSED, '/admin/join-requests': NOBODY_ASKING } });

    expect(await screen.findByText('The disk is full')).toBeTruthy();
    expect(figures()).toEqual(['Users–', 'Online–', 'Invitations1pending']);
  });

  it('is not drawn while nobody is on it', async () => {
    people({ answers: { 'GET /invites': [], '/admin/join-requests': NOBODY_ASKING } });
    await screen.findByText('lea');

    expect(screen.queryByText('Pending invitations')).toBeNull();
    expect(screen.queryByText('Join requests')).toBeNull();
  });
});

describe('the people asking to join', () => {
  it('lets one in under the name they asked for', async () => {
    const { heard } = people({
      answers: { 'POST /admin/join-requests/j1/approve': { user: signedIn(['playback']) } },
    });
    await screen.findByText('Noa · noa@example.test');

    press('Approve');
    await screen.findByText('Let Noa in');
    press('Approve');

    await waitFor(() => expect(heard).toContain('POST /admin/join-requests/j1/approve'));
  });

  it('lets nobody in with no right at all', async () => {
    people();
    await screen.findByText('Noa · noa@example.test');
    press('Approve');
    await screen.findByText('Let Noa in');

    tap(screen.getAllByText('Playback').at(-1));

    const approve = screen.getAllByRole('button', { name: 'Approve' }).at(-1);
    await waitFor(() => expect(approve?.getAttribute('aria-disabled')).toBe('true'));
  });

  it('declines one', async () => {
    const { heard } = people({ answers: { 'POST /admin/join-requests/j1/decline': {} } });
    await screen.findByText('Noa · noa@example.test');

    press('Decline');

    await waitFor(() => expect(heard).toContain('POST /admin/join-requests/j1/decline'));
  });

  it('lets someone declined ask again', async () => {
    const { heard } = people({ answers: { 'DELETE /admin/join-requests/j2': {} } });
    tap(await screen.findByText('1 declined request'));

    press('Let them ask again');

    await waitFor(() => expect(heard).toContain('DELETE /admin/join-requests/j2'));
  });
});
