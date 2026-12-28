import { KromaApiError } from '@kromatv/client';
import { KitProvider } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SWISS = { country: 'CH', household: 'FR', countries: ['CH', 'DE', 'FR'] };

const app = vi.hoisted(() => ({
  user: { hasPin: true },
  replace: vi.fn(),
  switchProfile: vi.fn(),
  createKids: vi.fn(),
  back: { held: false, press: () => {} },
}));

vi.mock('expo-router', () => ({ useRouter: () => ({ replace: app.replace }) }));
vi.mock('expo-router/react-navigation', async (original) => ({
  ...(await original<object>()),
  usePreventRemove: (...[held, press]: [boolean, () => void]) => {
    app.back = { held, press };
  },
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ user: app.user, switchProfile: app.switchProfile }),
  useClient: () => ({
    accounts: { ratings: { get: () => Promise.resolve(SWISS) } },
    admin: { createKids: app.createKids },
  }),
}));
vi.mock('#mobile/components/page-header.component', () => ({
  PageHeader: ({ title }: { title: string }) => title,
}));
vi.mock('#mobile/components/ui', async () => ({
  ...(await import('#mobile/components/ui/states.component')),
  Screen: ({ children }: { children: ReactNode }) => children,
}));

const { default: AddKids } = await import('../app/(app)/add-kids');

async function open() {
  render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      {onScreen(<AddKids />)}
    </KitProvider>,
  );
  await screen.findByText('Switzerland');
}

function fillIn(name: string, level: string) {
  fireEvent.change(screen.getByLabelText('admin.name'), { target: { value: name } });
  fireEvent.click(screen.getByText(level));
}

const submit = () => fireEvent.click(screen.getByText('admin.addKidsConfirm'));

beforeEach(() => {
  app.user = { hasPin: true };
  app.createKids.mockResolvedValue({ user: { id: 'kid' } });
});

describe('a Kids profile made from the phone', () => {
  it('is made at the level picked, then the phone is back at the gate', async () => {
    await open();
    fillIn(' Léo ', '7+');

    submit();

    await waitFor(() => expect(app.switchProfile).toHaveBeenCalledTimes(1));
    expect(app.createKids).toHaveBeenCalledWith({
      username: 'Léo',
      level: 7,
      libraries: null,
      ratingsCountry: 'CH',
    });
  });

  it('waits for a name and a level', async () => {
    await open();

    submit();

    expect(app.createKids).not.toHaveBeenCalled();
  });

  it('keeps what was typed while another ratings country is picked', async () => {
    await open();
    fillIn('Léo', '7+');

    fireEvent.click(screen.getByText('Switzerland'));
    expect(screen.getByText('admin.kidsCountryHint')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Germany' }));
    submit();

    await waitFor(() => expect(app.createKids).toHaveBeenCalled());
    expect(app.createKids.mock.calls[0]?.[0]).toMatchObject({
      username: 'Léo',
      ratingsCountry: 'DE',
    });
  });

  it('goes back from the ratings countries to the form, then lets the phone leave', async () => {
    await open();
    expect(app.back.held).toBe(false);
    fireEvent.click(screen.getByText('Switzerland'));
    expect(app.back.held).toBe(true);

    act(() => app.back.press());

    expect(screen.getByLabelText('admin.name')).toBeTruthy();
    expect(app.back.held).toBe(false);
  });

  it('says why the server refused, and stays on the form', async () => {
    app.createKids.mockRejectedValue(new KromaApiError(409, 'no', { error: 'Name taken' }));
    await open();
    fillIn('Léo', '7+');

    submit();

    expect(await screen.findByText('Name taken')).toBeTruthy();
    expect(app.switchProfile).not.toHaveBeenCalled();
  });
});

async function makeWithoutPin() {
  app.user = { hasPin: false };
  await open();
  fillIn('Léo', '7+');
  submit();
  await screen.findByText('admin.kidsPinOfferTitle');
}

describe('an admin without a PIN', () => {
  it('is offered one before the gate', async () => {
    await makeWithoutPin();

    fireEvent.click(screen.getByText('admin.kidsPinOfferSet'));

    expect(app.replace).toHaveBeenCalledWith('/(app)/profile-pin');
    expect(app.switchProfile).not.toHaveBeenCalled();
  });

  it('may do without', async () => {
    await makeWithoutPin();

    fireEvent.click(screen.getByText('admin.kidsPinOfferSkip'));

    expect(app.switchProfile).toHaveBeenCalledTimes(1);
  });
});
