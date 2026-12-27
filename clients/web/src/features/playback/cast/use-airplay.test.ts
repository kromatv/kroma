// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useAirPlay } from './use-airplay.hook';

function safariVideo() {
  return Object.assign(document.createElement('video'), {
    webkitShowPlaybackTargetPicker: vi.fn(),
    webkitCurrentPlaybackTargetIsWireless: false,
  });
}

function availability(video: HTMLVideoElement, value: string) {
  const event = Object.assign(new Event('webkitplaybacktargetavailabilitychanged'), {
    availability: value,
  });
  act(() => {
    video.dispatchEvent(event);
  });
}

function route(video: ReturnType<typeof safariVideo>, to: { wireless: boolean }) {
  video.webkitCurrentPlaybackTargetIsWireless = to.wireless;
  act(() => {
    video.dispatchEvent(new Event('webkitcurrentplaybacktargetiswirelesschanged'));
  });
}

function mount(video: HTMLVideoElement, surface = { key: '0:0', native: true }) {
  const ref = { current: video };
  return renderHook(() => useAirPlay(ref, surface));
}

function inSafari(surface?: Parameters<typeof mount>[1]) {
  const video = safariVideo();
  return { video, result: mount(video, surface).result };
}

function remounted() {
  const first = safariVideo();
  const second = safariVideo();
  const ref = { current: first };
  const view = renderHook(({ key }) => useAirPlay(ref, { key, native: true }), {
    initialProps: { key: '0:0' },
  });
  ref.current = second;
  view.rerender({ key: '120:0' });
  return { first, second, result: view.result };
}

describe('useAirPlay', () => {
  it('offers nothing in a browser with no AirPlay picker', () => {
    const video = document.createElement('video');
    const { result } = mount(video);

    availability(video, 'available');

    expect(result.current.available).toBe(false);
    expect(result.current.show).not.toThrow();
  });

  it('offers AirPlay once Safari reports a screen in reach', () => {
    const { video, result } = inSafari();

    availability(video, 'available');

    expect(result.current.available).toBe(true);
  });

  it('offers nothing for a stream fed through Media Source Extensions', () => {
    const { video, result } = inSafari({ key: '0:0', native: false });

    availability(video, 'available');

    expect(result.current.available).toBe(false);
  });

  it('marks the element as one AirPlay may carry', () => {
    const { video } = inSafari();

    expect(video.getAttribute('x-webkit-airplay')).toBe('allow');
  });

  it('stops offering it when Safari reports the screen gone', () => {
    const { video, result } = inSafari();
    availability(video, 'available');

    availability(video, 'not-available');

    expect(result.current.available).toBe(false);
  });

  it('says AirPlay has the picture once Safari sends it to the screen', () => {
    const { video, result } = inSafari();

    route(video, { wireless: true });

    expect(result.current.active).toBe(true);
  });

  it('says the picture is back once Safari brings it home', () => {
    const { video, result } = inSafari();
    route(video, { wireless: true });

    route(video, { wireless: false });

    expect(result.current.active).toBe(false);
  });

  it('reads a picture already on the screen when it starts listening', () => {
    const video = safariVideo();
    video.webkitCurrentPlaybackTargetIsWireless = true;

    const { result } = mount(video);

    expect(result.current.active).toBe(true);
  });

  it("opens Safari's picker when asked", () => {
    const { video, result } = inSafari();

    result.current.show();

    expect(video.webkitShowPlaybackTargetPicker).toHaveBeenCalledTimes(1);
  });

  it('listens to the element mounted under a new key', () => {
    const { second, result } = remounted();

    route(second, { wireless: true });

    expect(result.current.active).toBe(true);
  });

  it('no longer listens to the element it replaced', () => {
    const { first, result } = remounted();

    route(first, { wireless: true });

    expect(result.current.active).toBe(false);
  });
});
