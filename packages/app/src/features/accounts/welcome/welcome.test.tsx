import { signedInUser } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AVATARS, AvatarServer } from '#app/features/accounts/avatar/avatars.fixture';
import type { WelcomeProps } from './use-welcome.hook';
import { Welcome } from './welcome.component';

const LEA = signedInUser({ id: 'lea', username: 'lea.martin' });

const onChange = vi.fn<WelcomeProps['onChange']>();
const onDone = vi.fn();
const patched = vi.fn<(body: unknown) => Response | Promise<Response>>();

const inputHost = createInputTestHost();

const answer = async (request: Request) =>
  request.method === 'PATCH' ? patched(await request.json()) : Response.json(AVATARS);

function open() {
  inputHost.render(
    <AvatarServer answer={answer}>
      <I18nProvider locale="en">
        <KitProvider config={{ entry: { physicalKeyboard: true } }}>
          <Welcome user={LEA} pickPhoto={async () => null} onChange={onChange} onDone={onDone} />
        </KitProvider>
      </I18nProvider>
    </AvatarServer>,
  );
}

const name = () => screen.getByLabelText<HTMLInputElement>('Username');

const type = (value: string) => fireEvent.change(name(), { target: { value } });

const go = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Continue' })));

afterEach(() => {
  vi.resetAllMocks();
});

describe('the welcome of a new account', () => {
  it('shows the name and the picture the account was given', () => {
    open();

    expect(name().value).toBe('lea.martin');
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeTruthy();
  });

  it('goes on at once when the name is kept', async () => {
    open();

    await go();

    expect(patched).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('saves another name before it goes on', async () => {
    patched.mockReturnValue(Response.json({ user: { ...LEA, username: 'Léa' } }));
    open();

    type(' Léa ');
    await go();

    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(patched).toHaveBeenCalledExactlyOnceWith({ username: 'Léa' });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ username: 'Léa' });
  });

  it('stays, and says why, when the name is taken', async () => {
    const taken = { error: 'This username is already taken' };
    patched.mockReturnValue(Response.json(taken, { status: 409 }));
    open();

    type('max');
    await go();

    expect(await screen.findByText(taken.error)).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    expect(name().value).toBe('max');
  });

  it('takes no blank name', async () => {
    open();

    type('  ');
    await go();
    await act(async () => fireEvent.keyDown(name(), { key: 'Enter' }));

    expect(patched).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});
