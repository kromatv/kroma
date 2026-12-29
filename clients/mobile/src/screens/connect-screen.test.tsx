import { KitProvider } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const FORM = '/sign-in?phase=form';
const ADDRESS = 'connect.serverPlaceholder';

const router = vi.hoisted(() => ({
  replace: vi.fn(),
  back: vi.fn(),
  canGoBack: vi.fn(() => true),
}));
const session = vi.hoisted(() => ({ connect: vi.fn((_url: string) => Promise.resolve()) }));

vi.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI' },
  useNetworkState: () => ({ type: 'WIFI' }),
}));
vi.mock('expo-router', () => ({ useRouter: () => router }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => session }));
vi.mock('#mobile/components/gate-settings.component', () => ({ GateSettings: () => null }));
vi.mock('#mobile/components/ui', () => import('#mobile/components/ui/states.component'));

const { default: Connect } = await import('../app/connect');

function open() {
  render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      {onScreen(<Connect />)}
    </KitProvider>,
  );
}

const type = (address: string) =>
  fireEvent.change(screen.getByPlaceholderText(ADDRESS), { target: { value: address } });

const enter = () => fireEvent.keyDown(screen.getByPlaceholderText(ADDRESS), { key: 'Enter' });

beforeEach(() => {
  router.canGoBack.mockReturnValue(true);
  session.connect.mockResolvedValue(undefined);
});

describe('adding a server by its address', () => {
  it('opens its sign-in form once it answers', async () => {
    open();
    type(' attic.local:4040 ');

    fireEvent.click(screen.getByText('connect.connect'));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(FORM));
    expect(session.connect).toHaveBeenCalledWith('attic.local:4040');
  });

  it('asks it once however many times the key is pressed', () => {
    session.connect.mockReturnValue(new Promise(() => undefined));
    open();
    type('attic.local');

    enter();
    enter();

    expect(session.connect).toHaveBeenCalledTimes(1);
    expect(screen.getByText('connect.connectingServer')).toBeTruthy();
  });

  it('opens an invitation pasted in place of the address', async () => {
    open();
    type('https://attic.test/join?invite=i1');

    enter();

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledExactlyOnceWith({
        pathname: '/join',
        params: { server: 'https://attic.test', invite: 'i1' },
      }),
    );
    expect(session.connect).not.toHaveBeenCalled();
  });

  it('asks nothing of an empty address', () => {
    open();
    type('   ');

    enter();

    expect(session.connect).not.toHaveBeenCalled();
  });

  it('says nothing answered there, until the address changes', async () => {
    session.connect.mockRejectedValue(new Error('no answer'));
    open();
    type('nowhere');
    enter();
    await screen.findByText('connect.unreachable');

    type('nowhere.local');

    expect(screen.queryByText('connect.unreachable')).toBeNull();
    expect(screen.getByText('connect.connect')).toBeTruthy();
  });

  it('says the Wi-Fi may block an address outside it', async () => {
    session.connect.mockRejectedValue(new Error('no answer'));
    open();
    type('max.kroma.direct');

    enter();

    expect(await screen.findByText('connect.unreachableOnWifi')).toBeTruthy();
  });

  it('says which address it asks for, by the name of the field and a line under it', () => {
    open();

    expect(screen.getByLabelText('connect.serverAddress')).toBe(
      screen.getByPlaceholderText(ADDRESS),
    );
    expect(screen.getByText('connect.serverAddressHint')).toBeTruthy();
  });
});

describe('the way back', () => {
  it('leads to the screen that opened this one', () => {
    open();

    fireEvent.click(screen.getByRole('button', { name: 'common.back' }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('leads to the profiles when nothing opened this screen', () => {
    router.canGoBack.mockReturnValue(false);
    open();

    fireEvent.click(screen.getByRole('button', { name: 'common.back' }));

    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/');
  });

  it('is read as it is pressed, not as the screen opened', () => {
    router.canGoBack.mockReturnValue(false);
    open();
    router.canGoBack.mockReturnValue(true);

    fireEvent.click(screen.getByRole('button', { name: 'common.back' }));

    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
