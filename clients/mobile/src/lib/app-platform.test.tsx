import { ItemId } from '@kromatv/client/media';
import { Room } from '@kromatv/client/together';
import { render, renderHook, screen } from '@testing-library/react';
import { Linking, Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callOnDemand, FacePicture } from '@kromatv/room-call/native';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';

interface Fakes {
  serverUrl: string | null;
  client: object | null;
  clientFor: ReturnType<typeof vi.fn>;
  resolve: ReturnType<typeof vi.fn>;
  buzz: ReturnType<typeof vi.fn>;
  tick: ReturnType<typeof vi.fn>;
}

const app = vi.hoisted((): Fakes => ({
  serverUrl: null,
  client: null,
  clientFor: vi.fn(),
  resolve: vi.fn(),
  buzz: vi.fn(),
  tick: vi.fn(),
}));

const BEACON = vi.hoisted(() => ({ browse: vi.fn() }));
const ROUTER = vi.hoisted(() => ({ push: vi.fn() }));

const ROOM = Room.parse({
  id: 'room-1',
  itemId: 'itm_1',
  phase: 'playing',
  anchor: { positionMs: 0, atServerMs: 0 },
  seq: 1,
  members: [],
});
const SCREEN = vi.hoisted(() => ({
  focused: true,
  introIsOver: true,
  play: vi.fn(),
  toggle: vi.fn(),
}));
const GUTTERS = vi.hoisted(() => ({ paddingLeft: 47, paddingRight: 16 }));
const INSETS = vi.hoisted(() => ({ top: 59, bottom: 0, left: 0, right: 0 }));

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<PhoneTitleMenuProps>) => children(undefined),
}));
vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ serverUrl: app.serverUrl, client: app.client }),
}));
vi.mock('#mobile/components/sign-in-hooks', () => ({ useClientCache: () => app.clientFor }));
vi.mock('@kromatv/lan-beacon', () => ({ lanBeacon: BEACON }));
vi.mock('expo-router', () => ({ useRouter: () => ROUTER, useIsFocused: () => SCREEN.focused }));
vi.mock('#mobile/lib/brand-film', () => ({
  useBrandFilm: () => ({ isOver: SCREEN.introIsOver }),
}));
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play: SCREEN.play }) }));
vi.mock('#mobile/lib/my-list.hook', () => ({
  useMyList: (id: string) => ({ inList: id === 'itm_saved', toggle: SCREEN.toggle }),
}));
vi.mock('#mobile/lib/layout', () => ({ useGutters: () => ({ style: GUTTERS }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => INSETS }));
vi.mock('expo-haptics', () => ({
  notificationAsync: app.buzz,
  selectionAsync: app.tick,
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

const { useMobileAppPlatform } = await import('./app-platform.hook');

beforeEach(() => {
  SCREEN.focused = true;
  SCREEN.introIsOver = true;
  app.clientFor.mockReturnValue({ media: { artwork: { resolve: app.resolve } } });
  app.resolve.mockImplementation((path: string) => `https://nas.local${path}`);
  app.buzz.mockResolvedValue(undefined);
  app.tick.mockResolvedValue(undefined);
});

describe('the phone platform the shared screens read', () => {
  it('resolves an image against the server the session is on', () => {
    app.serverUrl = 'https://nas.local';

    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.imageUrl('/api/images/google.svg')).toBe(
      'https://nas.local/api/images/google.svg',
    );
    expect(app.clientFor).toHaveBeenCalledWith('https://nas.local');
  });

  it('has no address for an image before a server is chosen', () => {
    app.serverUrl = null;

    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.imageUrl('/api/images/google.svg')).toBeNull();
    expect(app.clientFor).not.toHaveBeenCalled();
  });

  it('hands over the signed-in client', () => {
    app.client = { signedIn: true };

    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.client).toBe(app.client);
  });

  it('has no client before a sign-in', () => {
    app.client = null;

    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.client).toBeNull();
  });

  it('looks for televisions on the link with the phone beacon', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.lan).toBe(BEACON);
  });

  it('talks and shows faces in a room through the phone s own engine', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.callMedia).toBe(callOnDemand);
    expect(result.current.FacePicture).toBe(FacePicture);
  });

  it('opens the page of the app in the settings of the phone', () => {
    const opened = vi.fn(() => Promise.resolve());
    Reflect.set(Linking, 'openSettings', opened);
    const { result } = renderHook(() => useMobileAppPlatform());

    result.current.openSettings?.();

    expect(opened).toHaveBeenCalledOnce();
    Reflect.deleteProperty(Linking, 'openSettings');
  });

  it('answers a television signing in with a success buzz', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    result.current.feedback?.('granted');

    expect(app.buzz).toHaveBeenCalledWith('success');
  });

  it('answers a refused sign-in with a warning buzz', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    result.current.feedback?.('refused');

    expect(app.buzz).toHaveBeenCalledWith('warning');
  });

  it('keeps the same platform while nothing it reads has changed', () => {
    const { result, rerender } = renderHook(() => useMobileAppPlatform());
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });

  it('opens a film on its item screen', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    result.current.openTitle({ type: 'movie', id: 'itm_1' });

    expect(ROUTER.push).toHaveBeenCalledWith('/item/itm_1');
  });

  it('opens a show on its show screen', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    result.current.openTitle({ type: 'show', id: 'shw_1' });

    expect(ROUTER.push).toHaveBeenCalledWith('/show/shw_1');
  });

  it.each(['openRoom', 'watchInRoom'] as const)(
    'opens the player on the title of a room, handed the room (%s)',
    (member) => {
      const { result } = renderHook(() => useMobileAppPlatform());

      result.current[member](ROOM);

      expect(ROUTER.push).toHaveBeenCalledWith({
        pathname: '/player/[id]',
        params: { id: 'itm_1', room: 'room-1' },
      });
    },
  );

  it("draws what a title's link holds, the press being the control's", () => {
    const { result } = renderHook(() => useMobileAppPlatform());
    const { TitleLink } = result.current;

    render(
      <TitleLink type="show" id="shw_1">
        <Text>Andor</Text>
      </TitleLink>,
    );

    expect(screen.getByText('Andor')).toBeTruthy();
  });

  it("keeps the page's gutters at the ends of a row that runs to its edges", () => {
    const { result } = renderHook(() => useMobileAppPlatform());
    const { PageGutters } = result.current;
    const drawn = vi.fn(() => null);

    render(<PageGutters>{drawn}</PageGutters>);

    expect(drawn).toHaveBeenCalledWith(GUTTERS);
  });

  it('leaves a row nothing of the page to cancel, the page padding nothing itself', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.pagePadding).toEqual({
      top: 0,
      side: { base: 0, md: 0, lg: 0, tv: 0 },
    });
  });

  it("draws what the player's link holds, the press being the control's", () => {
    const { result } = renderHook(() => useMobileAppPlatform());
    const { PlayLink } = result.current;

    render(
      <PlayLink id={ItemId.parse('itm_1')}>
        <Text>Heat</Text>
      </PlayLink>,
    );

    expect(screen.getByText('Heat')).toBeTruthy();
  });

  it('plays a film where the phone plays it, here or on the television it drives', () => {
    const { result } = renderHook(() => useMobileAppPlatform());
    const { PlayPress } = result.current;

    render(
      <PlayPress>
        {(play) => <Text onPress={() => play(ItemId.parse('itm_1'))}>Play</Text>}
      </PlayPress>,
    );
    screen.getByText('Play').click();

    expect(SCREEN.play).toHaveBeenCalledWith('itm_1');
  });

  it("tells a title's mark from the viewer's list", () => {
    const { result } = renderHook(() => useMobileAppPlatform());
    const { MyList } = result.current;
    const drawn = vi.fn(() => null);

    render(<MyList id={ItemId.parse('itm_saved')}>{drawn}</MyList>);

    expect(drawn).toHaveBeenCalledWith({ inList: true, toggle: SCREEN.toggle });
  });

  it.each([
    ['in front', { focused: true, introIsOver: true }, true],
    ['behind while another screen is on top of it', { focused: false, introIsOver: true }, false],
    ['behind while the brand film plays over it', { focused: true, introIsOver: false }, false],
  ])('says a page is %s', (_, screenIs, inFront) => {
    Object.assign(SCREEN, screenIs);
    const { result } = renderHook(() => useMobileAppPlatform());
    const { PageInFront } = result.current;
    const drawn = vi.fn(() => null);

    render(<PageInFront>{drawn}</PageInFront>);

    expect(drawn).toHaveBeenCalledWith(inFront);
  });

  it('answers a selection moving under a finger with a light tick', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    result.current.feedback?.('selection');

    expect(app.tick).toHaveBeenCalledOnce();
    expect(app.buzz).not.toHaveBeenCalled();
  });

  it("docks a control to the screen's edge between the safe-area insets", () => {
    const { result } = renderHook(() => useMobileAppPlatform());
    const { EdgeDock } = result.current;

    render(
      <EdgeDock>
        <Text>A</Text>
      </EdgeDock>,
    );
    const dock = screen.getByText('A').parentElement;

    expect(dock?.style.top).toBe('59px');
    expect(dock?.style.bottom).toBe('12px');
  });
});
