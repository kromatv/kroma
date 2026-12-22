// @vitest-environment jsdom

import type { CastReceiver } from '@kromatv/client/cast';
import { RoomCallContext } from '@kromatv/core/react';
import { FakeCall } from '@kromatv/core/test';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { filmPlaying, television } from './television.fixture';

const cast = vi.hoisted((): { active: CastReceiver | null; at: number } => ({
  active: null,
  at: 0,
}));
const send = vi.hoisted(() => vi.fn(async (_command: { type: string }) => undefined));
const push = vi.hoisted(() => vi.fn());
const art = vi.hoisted((): { poster: string | null } => ({ poster: null }));

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => ({ active: cast.active, send }),
  useCastPosition: () => cast.at,
}));
vi.mock('expo-image', () => ({
  Image: ({ source }: Readonly<{ source: { uri: string } }>) => (
    <img src={source.uri} alt="poster" />
  ),
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: Record<string, string>) =>
    [key, ...Object.values(vars ?? {})].join(' '),
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ media: { artwork: { posterFor: () => art.poster } } }),
}));

const { CastMiniBar } = await import('./cast-mini-bar.component');

function driving(active: CastReceiver | null, at = 0) {
  Object.assign(cast, { active, at });
  return render(<CastMiniBar />);
}

function talkingBeside(call: FakeCall) {
  cast.active = television();
  render(
    <RoomCallContext value={call}>
      <CastMiniBar />
    </RoomCallContext>,
  );
}

const filled = (width: string) =>
  [...document.querySelectorAll<HTMLElement>('[style]')].some((box) => box.style.width === width);

afterEach(() => {
  cleanup();
  art.poster = null;
  send.mockClear();
  push.mockClear();
});

describe('CastMiniBar', () => {
  it('is not there while no television is driven', () => {
    const { container } = driving(null);

    expect(container.childElementCount).toBe(0);
  });

  it('says a television plays nothing, with nothing to pause', () => {
    driving(television());

    expect(screen.getByText('cast.idle')).toBeTruthy();
    expect(screen.getByText('cast.playingOn Salon')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'player.pause' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'player.play' })).toBeNull();
    expect(filled('0%')).toBe(true);
  });

  it('names what plays, its poster beside it', () => {
    art.poster = '/poster/dune';

    driving(television({ nowPlaying: filmPlaying() }));

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('src')).toBe('/poster/dune');
  });

  it("prefers the catalogue's own name for it", () => {
    driving(television({ nowPlaying: filmPlaying({ matched: 'Dune: Part One' }) }));

    expect(screen.getByText('Dune: Part One')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it.each([
    ['playing', 'player.pause', 'pause'],
    ['paused', 'player.play', 'resume'],
  ])('offers what a %s television can do, without opening the remote', (state, label, type) => {
    driving(television({ nowPlaying: filmPlaying({ state }) }));

    fireEvent.click(screen.getByRole('button', { name: label }));

    expect(send).toHaveBeenCalledExactlyOnceWith({ type });
    expect(push).not.toHaveBeenCalled();
  });

  it('opens the remote on a press', () => {
    driving(television());

    fireEvent.click(screen.getByRole('button', { name: 'cast.playingOn Salon' }));

    expect(push).toHaveBeenCalledExactlyOnceWith('/cast');
  });

  it.each([
    [1_500_000, '25%'],
    [9_000_000, '100%'],
  ])('fills with how far in it is, %d ms being %s', (at, width) => {
    driving(television({ nowPlaying: filmPlaying({ durationMs: 6_000_000 }) }), at);

    expect(filled(width)).toBe(true);
  });

  it('says nothing of a microphone that is off', () => {
    talkingBeside(new FakeCall());

    expect(screen.queryByRole('button', { name: 'together.mic.label' })).toBeNull();
  });

  it('shows a microphone that is on, and turns it off without opening the remote', async () => {
    const call = new FakeCall();
    talkingBeside(call);
    await act(() => call.talk());

    fireEvent.click(screen.getByRole('button', { name: 'together.mic.label' }));

    expect(call.mute).toHaveBeenCalledOnce();
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'together.mic.label' })).toBeNull();
  });
});
