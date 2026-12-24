// @vitest-environment jsdom
import { AppPlatformContext, RoomPanelProvider } from '@kromatv/app';
import type { FacePictureProps } from '@kromatv/core';
import { testPlatform } from '@kromatv/app/test';
import { UserId } from '@kromatv/client/accounts';
import { RoomCallContext } from '@kromatv/core/react';
import { FakeCall, heldRoom } from '@kromatv/core/test';
import { RoomMember } from '@kromatv/client/together';
import { layout, onScreen, windowWidth } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEADER_BUTTON } from '#mobile/player/player-buttons';
import { PlayerRoomContext } from '#mobile/player/room/player-room';
import { playerRoom } from '#mobile/player/room/room.fixture';

const account = vi.hoisted(() => ({ user: { id: 'u-max', kids: false } }));

vi.mock('#mobile/lib/session', () => ({ useSession: () => account }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { OutsideRoom, RoomActions, RoomBeside, RoomFaces, RoomInstead, RoomOverlay, RoomSight } =
  await import('#mobile/player/room/room-chrome.component');
const { PortraitHeader } = await import('#mobile/player/portrait-header.component');

const ANA = { userId: 'u-ana', name: 'Ana' };
const MAX = { userId: 'u-max', name: 'Max' };

const Face = ({ picture }: Readonly<FacePictureProps>) => <span>{picture.id}</span>;

const PLATFORM = testPlatform({ FacePicture: Face });

const NOTCH = { top: 0, bottom: 0, left: 59, right: 21 };

const opened: ReturnType<typeof playerRoom>[] = [];

function InCall({ call, children }: Readonly<{ call: FakeCall; children: ReactNode }>) {
  return (
    <AppPlatformContext value={PLATFORM}>
      <RoomCallContext value={call}>{children}</RoomCallContext>
    </AppPlatformContext>
  );
}

function calling(ui: ReactElement) {
  const call = new FakeCall();
  const part = { peer: 't', mic: false, camera: true };
  return { ...inRoom(<InCall call={call}>{ui}</InCall>, part), call };
}

function insetOfFaces() {
  const box = [...document.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  if (!box) {
    throw new Error('no faces over the picture');
  }
  layout(box, { width: 764, height: 390 });
  return box.parentElement ?? box;
}

function inRoom(ui: ReactElement, part?: object) {
  const members = [ANA, MAX].map((who) =>
    RoomMember.parse({ ...who, state: 'watching', call: part }),
  );
  const started = playerRoom(heldRoom({ members }));
  opened.push(started);
  render(
    onScreen(
      <QueryClientProvider client={new QueryClient()}>
        <PlayerRoomContext value={started.room}>
          <RoomPanelProvider session={started.session}>{ui}</RoomPanelProvider>
        </PlayerRoomContext>
      </QueryClientProvider>,
    ),
  );
  const paused = () =>
    act(() => {
      started.send({
        type: 'together.room',
        room: heldRoom({ seq: 5 }),
        change: { by: ANA, kind: 'pause' },
      });
    });
  return { ...started, paused };
}

beforeEach(() => {
  vi.useFakeTimers();
  account.user.kids = false;
});

afterEach(() => {
  for (const { session } of opened.splice(0)) {
    session.stop();
  }
  cleanup();
});

describe('the banners over a phone player in a room', () => {
  it('names what someone else did', () => {
    const { paused } = inRoom(<RoomOverlay top={12} controls={false} />);

    paused();

    expect(screen.getByText('Ana paused')).toBeTruthy();
  });

  it('stands where the chrome says the picture is clear', () => {
    const { paused } = inRoom(<RoomOverlay top={64} controls={false} />);

    paused();

    const lane = screen.getByText('Ana paused').closest('[aria-live]');
    expect(lane && getComputedStyle(lane).top).toBe('64px');
  });

  it('keeps out of sight while the controls show', () => {
    const { paused } = inRoom(<RoomOverlay top={12} controls />);

    paused();

    const lane = screen.getByText('Ana paused').closest('[aria-live]')?.parentElement;
    expect(lane && getComputedStyle(lane).opacity).toBe('0');
  });

  it('draws nothing outside a room', () => {
    const { container } = render(onScreen(<RoomOverlay top={12} controls={false} />));

    expect(container.textContent).toBe('');
  });
});

describe('the room buttons of a phone player', () => {
  it('keeps the bar they sit in up while the reactions are open', () => {
    const release = vi.fn();
    const hold = vi.fn(() => release);
    inRoom(<RoomActions hold={hold} />);

    fireEvent.click(screen.getByRole('button', { name: 'React' }));

    expect(hold).toHaveBeenCalledOnce();
    expect(release).not.toHaveBeenCalled();
  });

  it('offers the reactions and the room pill', () => {
    inRoom(<RoomActions />);

    expect(screen.getByRole('button', { name: 'React' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '2 people watching' })).toBeTruthy();
  });

  it('offers nothing outside a room', () => {
    const { container } = render(onScreen(<RoomActions />));

    expect(container.textContent).toBe('');
  });
});

describe('the top of an upright player in a room', () => {
  it('draws the room buttons the way it draws its own', () => {
    inRoom(
      <PortraitHeader onBack={vi.fn()} onCast={vi.fn()} onSettings={vi.fn()}>
        <RoomActions look={HEADER_BUTTON} />
      </PortraitHeader>,
    );

    const fills = screen
      .getAllByRole('button')
      .map((button) => getComputedStyle(button).backgroundColor);

    expect(fills).toHaveLength(5);
    expect(new Set(fills)).toEqual(new Set(['rgba(0, 0, 0, 0)']));
  });
});

describe('the faces over a phone player s picture', () => {
  it('come with a camera button beside the microphone', async () => {
    windowWidth(844);
    const { call } = calling(<RoomActions />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Camera' })));

    expect(call.show).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Microphone' })).toBeTruthy();
  });

  it('show inside the notch, under the controls', () => {
    const { call } = calling(<RoomFaces insets={NOTCH} top={64} bottom={130} />);
    call.see(new Map([[UserId.parse('u-ana'), { id: 'face of Ana' }]]));

    const inset = insetOfFaces();

    const row = screen.getByText('face of Ana').closest<HTMLElement>('[style*="transform"]');
    expect(row?.style.transform).toContain('64px');
    expect(getComputedStyle(inset).left).toBe('59px');
  });

  it('are nothing outside a room', () => {
    const { container } = render(onScreen(<RoomFaces insets={NOTCH} top={0} bottom={0} />));

    expect(container.textContent).toBe('');
  });
});

describe('the room panel of a phone player', () => {
  it('takes the place of the details once the pill opens it', () => {
    inRoom(
      <>
        <RoomActions />
        <RoomInstead title="Dune">details</RoomInstead>
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: '2 people watching' }));

    expect([screen.queryByText('details'), screen.getByText('No messages yet.')]).toEqual([
      null,
      expect.anything(),
    ]);
  });

  it('leaves the details alone while it is shut', () => {
    inRoom(<RoomInstead title="Dune">details</RoomInstead>);

    expect(screen.getByText('details')).toBeTruthy();
  });

  it('docks beside the picture once opened in fullscreen', () => {
    inRoom(
      <RoomBeside fullscreen title="Dune">
        <RoomActions />
      </RoomBeside>,
    );

    fireEvent.click(screen.getByRole('button', { name: '2 people watching' }));

    expect(screen.getByText('No messages yet.')).toBeTruthy();
  });

  it('stays shut beside a picture that is not fullscreen', () => {
    inRoom(
      <RoomBeside fullscreen={false} title="Dune">
        <RoomActions />
      </RoomBeside>,
    );

    fireEvent.click(screen.getByRole('button', { name: '2 people watching' }));

    expect(screen.queryByText('No messages yet.')).toBeNull();
  });
});

describe('what a phone player tells its room of where the picture is', () => {
  it('says the picture shows elsewhere', () => {
    const { room } = inRoom(<RoomSight elsewhere />);

    expect(room.see).toHaveBeenCalledWith(true);
  });

  it('lets the player draw outside a room', () => {
    render(
      onScreen(
        <>
          <RoomSight elsewhere />
          <span>picture</span>
        </>,
      ),
    );

    expect(screen.getByText('picture')).toBeTruthy();
  });
});

describe('a speed control of a phone player', () => {
  it('is offered outside a room', () => {
    render(onScreen(<OutsideRoom>speed</OutsideRoom>));

    expect(screen.getByText('speed')).toBeTruthy();
  });

  it('is not offered in a room, where everyone watches at one speed', () => {
    inRoom(<OutsideRoom>speed</OutsideRoom>);

    expect(screen.queryByText('speed')).toBeNull();
  });
});
