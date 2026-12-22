// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import type { User } from '@kromatv/client/accounts';
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OwnerStep } from './owner-step.component';
import { pendingAnswer, type } from '#web/shared/lib/providers/page-stage.fixture';
import { canPress, OWNER, press, showStep } from './setup-screen.fixture';

const CREATE = 'Create my account';
const CREATING = 'Creating your account…';
const SAVE = 'Save and continue';
const NOT_CREATED = 'The account could not be created. Check the fields, then try again.';
const NOT_SAVED = 'The change could not be saved. Check the fields, then try again.';

const happened: string[] = [];
const register = vi.fn();
const update = vi.fn();
const updateUser = vi.fn();
const onBack = vi.fn();
const onCreated = vi.fn();

const step = <OwnerStep onBack={onBack} onCreated={onCreated} />;

function showForm() {
  return showStep(step, { auth: { register } });
}

function showOwner() {
  return showStep(step, {
    server: { accounts: { update } },
    auth: { user: OWNER, updateUser },
  });
}

function fill({ name = ' Ana ', email = ' ana@kroma.test ', password = ' correct horse ' } = {}) {
  type('Name', name);
  type('Email', email);
  type('Password', password);
}

function refusal(error: string) {
  return new KromaApiError(409, 'refused (409)', { error });
}

function recorded(name: string) {
  return () => {
    happened.push(name);
  };
}

beforeEach(() => {
  happened.length = 0;
  register.mockReset().mockImplementation(async () => recorded('register')());
  update.mockReset().mockImplementation(async () => {
    recorded('update')();
    return { user: OWNER };
  });
  updateUser.mockReset().mockImplementation(recorded('updateUser'));
  onCreated.mockReset().mockImplementation(recorded('moved on'));
  onBack.mockReset();
});

describe('the first account of a server', () => {
  it('asks for a name, an email and a password, and says what a password takes', async () => {
    await showForm();

    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeTruthy();
    expect(
      screen.getByText('You own this server. Everyone else gets their own account later.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Name').getAttribute('autocomplete')).toBe('username');
    expect(screen.getByLabelText('Email').getAttribute('autocomplete')).toBe('email');
    expect(screen.getByLabelText('Password').getAttribute('autocomplete')).toBe('new-password');
    expect(screen.getByLabelText('Password').getAttribute('type')).toBe('password');
    expect(screen.getByText('At least 8 characters.')).toBeTruthy();
  });

  it.each([
    { missing: 'nothing typed', typed: { name: '', email: '', password: '' } },
    { missing: 'a blank name', typed: { name: '  ' } },
    { missing: 'an address that is no email', typed: { email: 'ana' } },
    { missing: 'a password that is too short', typed: { password: 'short' } },
  ])('cannot be created with $missing, by the button or by Enter', async ({ typed }) => {
    await showForm();
    fill(typed);

    await press(CREATE);
    fireEvent.submit(screen.getByLabelText('Name'));

    expect(canPress(CREATE)).toBe(false);
    expect(register).not.toHaveBeenCalled();
  });

  it('is registered without the spaces around the name and the email, then the setup moves on', async () => {
    await showForm();
    fill();

    await press(CREATE);

    expect(register).toHaveBeenCalledExactlyOnceWith('ana@kroma.test', 'Ana', ' correct horse ');
    expect(onCreated).toHaveBeenCalledExactlyOnceWith();
    expect(happened).toEqual(['register', 'moved on']);
  });

  it.each(['Name', 'Email', 'Password'])('is created by Enter in the %s field', async (field) => {
    await showForm();
    fill();

    await act(async () => {
      fireEvent.keyDown(screen.getByLabelText(field), { key: 'Enter' });
    });

    expect(register).toHaveBeenCalledTimes(1);
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it('is created by a submitted form, which the browser does not send itself', async () => {
    await showForm();
    fill();
    let sentByBrowser = true;

    await act(async () => {
      sentByBrowser = fireEvent.submit(screen.getByLabelText('Name'));
    });

    expect(sentByBrowser).toBe(false);
    expect(register).toHaveBeenCalledTimes(1);
  });

  it('is asked for once while the server works, and the button says so', async () => {
    const made = pendingAnswer<void>();
    register.mockReturnValue(made.promise);
    await showForm();
    fill();
    await press(CREATE);

    await press(CREATING);
    await act(async () => {
      fireEvent.submit(screen.getByLabelText('Name'));
    });

    expect(register).toHaveBeenCalledTimes(1);
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: CREATING }).getAttribute('aria-busy')).toBe('true');

    await act(async () => made.answer());
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(canPress(CREATE)).toBe(true);
  });

  it.each([
    { reason: refusal('This email is taken.'), said: 'This email is taken.' },
    { reason: new Error('offline'), said: NOT_CREATED },
  ])('stays to be made when the server answers "$said"', async ({ reason, said }) => {
    register.mockRejectedValue(reason);
    await showForm();
    fill();

    await press(CREATE);

    expect(screen.getByText(said)).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();
    expect(canPress(CREATE)).toBe(true);
    expect(screen.getByLabelText('Password')).toHaveProperty('value', ' correct horse ');
  });

  it('forgets the last refusal as soon as it is asked for again', async () => {
    register.mockRejectedValueOnce(new Error('offline'));
    await showForm();
    fill();
    await press(CREATE);
    register.mockReturnValue(pendingAnswer<void>().promise);

    await press(CREATE);

    expect(screen.queryByText(NOT_CREATED)).toBeNull();
  });

  it('can be left for the step before', async () => {
    await showForm();

    await press('Back');

    expect(onBack).toHaveBeenCalledTimes(1);
    expect(register).not.toHaveBeenCalled();
  });
});

describe('an owner who comes back to the step', () => {
  it('reads that the account exists, with its name and email and no password', async () => {
    await showOwner();

    expect(screen.getByRole('heading', { name: 'Your account is ready' })).toBeTruthy();
    expect(
      screen.getByText(
        'The account exists and you own this server. Change your name or your email here if you like.',
      ),
    ).toBeTruthy();
    expect(screen.getByLabelText('Name')).toHaveProperty('value', 'Ana');
    expect(screen.getByLabelText('Email')).toHaveProperty('value', 'ana@kroma.test');
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.getByText('You change your password under Account, at any time.')).toBeTruthy();
  });

  it('goes on with nothing to save when nothing changed', async () => {
    await showOwner();

    await press('Continue');

    expect(happened).toEqual(['moved on']);
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    { field: 'Name', typed: ' Ana B ', sent: { username: 'Ana B', email: 'ana@kroma.test' } },
    { field: 'Email', typed: ' b@kroma.test ', sent: { username: 'Ana', email: 'b@kroma.test' } },
  ])('saves a new $field, keeps what the server answered, then goes on', async (change) => {
    const saved: Partial<User> = { ...OWNER, ...change.sent };
    update.mockImplementation(async () => {
      recorded('update')();
      return { user: saved };
    });
    await showOwner();
    type(change.field, change.typed);

    await press(SAVE);

    expect(update).toHaveBeenCalledExactlyOnceWith(change.sent);
    expect(updateUser).toHaveBeenCalledExactlyOnceWith(saved);
    expect(happened).toEqual(['update', 'updateUser', 'moved on']);
  });

  it('does not save on Enter in a field', async () => {
    await showOwner();
    type('Name', 'Ana B');

    await act(async () => {
      fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Enter' });
    });

    expect(happened).toEqual([]);
  });

  it.each([
    { field: 'Name', typed: ' ' },
    { field: 'Email', typed: 'ana' },
  ])('cannot go on with the $field "$typed"', async ({ field, typed }) => {
    await showOwner();
    type(field, typed);

    await press(SAVE);

    expect(canPress(SAVE)).toBe(false);
    expect(happened).toEqual([]);
  });

  it.each([
    { reason: refusal('This email is taken.'), said: 'This email is taken.' },
    { reason: new Error('offline'), said: NOT_SAVED },
  ])('stays on the step when the server answers "$said"', async ({ reason, said }) => {
    update.mockRejectedValue(reason);
    await showOwner();
    type('Email', 'b@kroma.test');

    await press(SAVE);

    expect(screen.getByText(said)).toBeTruthy();
    expect(happened).toEqual([]);
    expect(canPress(SAVE)).toBe(true);
  });

  it('waits for the server before going on', async () => {
    const saved = pendingAnswer<{ user: User }>();
    update.mockReturnValue(saved.promise);
    await showOwner();
    type('Name', 'Ana B');

    await press(SAVE);

    expect(screen.getByRole('button', { name: SAVE }).getAttribute('aria-busy')).toBe('true');
    expect(happened).toEqual([]);
  });

  it('can go back', async () => {
    await showOwner();

    await press('Back');

    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
