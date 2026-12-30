import { fakeClient } from '@kromatv/client/test';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const router = vi.hoisted(() => ({ navigate: vi.fn(), push: vi.fn() }));
const browser = vi.hoisted(() => ({ openBrowserAsync: vi.fn() }));
const phone = vi.hoisted((): { servers: { url: string }[]; client: unknown } => ({
  servers: [],
  client: null,
}));

vi.mock('expo-router', () => ({ useRouter: () => router }));
vi.mock('expo-web-browser', () => browser);
vi.mock('#mobile/lib/session', () => ({ useSession: () => phone }));

const { FollowLinks } = await import('./follow-links.component');
const { holdLink } = await import('./held-link');

const HOME = 'https://home.test';
const OTHER = 'https://other.test';

const arrive = (page: string) => act(() => holdLink({ page: new URL(page), approved: false }));

const arriveAndAsk = (page: string) =>
  act(async () => holdLink({ page: new URL(page), approved: false }));

const signedInAt = (url: string | null) =>
  fakeClient({ server: { address: () => Promise.resolve({ url }) } });

const agreeAndArrive = (page: string) =>
  act(() => holdLink({ page: new URL(page), approved: true }));

beforeEach(() => {
  phone.servers = [{ url: HOME }];
  phone.client = null;
  router.navigate.mockReset();
  router.push.mockReset();
  act(() => holdLink(null));
});

describe('a link that opens the app', () => {
  it("opens the app's screen for its page, on the server in use", () => {
    render(<FollowLinks signedInTo={HOME} />);

    arrive(`${HOME}/movies/m1`);

    expect(router.push).toHaveBeenCalledExactlyOnceWith('/item/m1');
  });

  it('opens the page of the server for one the app does not draw', () => {
    render(<FollowLinks signedInTo={HOME} />);

    arrive(`${HOME}/connect?code=1234`);

    expect(browser.openBrowserAsync).toHaveBeenCalledExactlyOnceWith(`${HOME}/connect?code=1234`);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens on the server in use when that is one of its addresses', async () => {
    phone.client = signedInAt(OTHER);
    render(<FollowLinks signedInTo={HOME} />);

    await arriveAndAsk(`${OTHER}/movies/m1`);

    expect(router.push).toHaveBeenCalledExactlyOnceWith('/item/m1');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('is asked about when it is an invitation to such an address', async () => {
    phone.client = signedInAt(OTHER);
    render(<FollowLinks signedInTo={HOME} />);

    await arriveAndAsk(`${OTHER}/join?invite=i1`);

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith({
      pathname: '/open',
      params: { page: `${OTHER}/join?invite=i1` },
    });
  });

  it('is asked about when it leads to another server', async () => {
    phone.client = signedInAt(HOME);
    render(<FollowLinks signedInTo={HOME} />);

    await arriveAndAsk(`${OTHER}/movies/m1`);

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith({
      pathname: '/open',
      params: { page: `${OTHER}/movies/m1` },
    });
  });

  it('is asked about before the first sign-in', () => {
    render(<FollowLinks signedInTo={null} />);

    arrive(`${OTHER}/movies/m1`);

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith({
      pathname: '/open',
      params: { page: `${OTHER}/movies/m1` },
    });
  });

  it('opens the invitation of a server the phone knows', () => {
    render(<FollowLinks signedInTo={null} />);

    arrive(`${HOME}/join?invite=i1`);

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith({
      pathname: '/join',
      params: { server: HOME, invite: 'i1' },
    });
  });

  it('is followed once, however often the app draws', () => {
    const { rerender } = render(<FollowLinks signedInTo={HOME} />);
    arrive(`${HOME}/movies/m1`);

    phone.servers = [{ url: HOME }, { url: OTHER }];
    rerender(<FollowLinks signedInTo={HOME} />);

    expect(router.push).toHaveBeenCalledOnce();
  });

  it('waits for the sign-in, and then opens its page', () => {
    const signedOut = render(<FollowLinks signedInTo={null} />);
    agreeAndArrive(`${OTHER}/movies/m1`);
    signedOut.unmount();

    render(<FollowLinks signedInTo={OTHER} />);

    expect(router.navigate).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/item/m1');
  });
});
