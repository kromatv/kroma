import { onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  EPISODE,
  FILM,
  NEXT,
  openPlayer,
  part,
  resetStage,
  stage,
  trail,
} from './player-body.fixture';

const FILE = 'file:///heat.mp4';
const ADA = { id: '7', name: 'Ada Moreau', seen: [] };

beforeEach(resetStage);

const settle = () => act(() => Promise.resolve());

describe('what the player opens', () => {
  it('starts on the account’s audio language and the subtitle already chosen', () => {
    stage.prefs.audio = 'en';
    stage.subs.tracks = [{ index: 4, language: 'fr', nativeSource: 's4' }];
    stage.subs.active = 4;

    openPlayer();

    expect(stage.asked).toMatchObject({ item: FILM, startSec: 30, audioIndex: 1, subtitle: 's4' });
  });

  it('puts a download on the account’s audio language once its file says what it holds', () => {
    stage.prefs.audio = 'en';
    const { again } = openPlayer({ localUri: FILE });
    const before = trail.splice(0);

    stage.engine = {
      ...stage.engine,
      offline: true,
      localAudio: [{ language: 'fr' }, { language: 'en' }],
    };
    again();
    again();

    expect(stage.asked).toMatchObject({ localUri: FILE, audioIndex: 0, subtitle: null });
    expect(before).toEqual([]);
    expect(trail).toEqual(['audio 1']);
  });

  it('leaves a download on its own track when the account asks for no language', () => {
    Object.assign(stage.engine, { offline: true, localAudio: [{ language: 'fr' }] });

    openPlayer({ localUri: FILE });

    expect(trail).toEqual([]);
  });

  it('opens again on the tracks picked the last time, over the languages of the account', () => {
    stage.prefs = { audio: 'fr', subtitle: 'en' };
    stage.subs.tracks = [{ index: 4, language: 'fr' }];
    const { unmount } = openPlayer();

    act(() => part('sheet').engine.setAudio(1));
    act(() => part('sheet').subs.pick(4));
    unmount();
    openPlayer();

    expect(trail).toEqual(['audio 1', 'subtitle 4', 'position 60']);
    expect(stage.asked.audioIndex).toBe(1);
    expect(stage.opensOn).toMatchObject({
      chosen: { itemId: FILM.id, index: 4, language: 'fr' },
      preferredLanguage: 'en',
    });
  });

  it('opens again without subtitles once they were turned off', () => {
    const { unmount } = openPlayer();

    act(() => part('sheet').subs.pick(null));
    unmount();
    openPlayer();

    expect(stage.opensOn.chosen).toBe('off');
  });

  it.each([
    { what: 'what follows an episode', opened: { item: EPISODE }, next: true, similar: false },
    { what: 'the titles like a film', opened: { item: FILM }, next: false, similar: true },
    {
      what: 'nothing for a download',
      opened: { item: EPISODE, localUri: FILE },
      next: false,
      similar: false,
    },
  ])('asks for $what', ({ opened, ...queries }) => {
    openPlayer(opened);

    expect({ what: '', ...stage.queries }).toEqual({ ...queries, what: '' });
  });

  it('remembers where it was as it closes', () => {
    const { unmount } = openPlayer();

    unmount();

    expect(trail).toEqual(['position 60']);
  });
});

describe('what the server is told of the playback', () => {
  it('names the languages of a stream', () => {
    stage.engine.audioIndex = 1;
    stage.subs.tracks = [{ index: 4, language: 'fre' }];
    stage.subs.active = 4;

    openPlayer();

    expect(part('beat').snapshot()).toEqual({
      positionSec: 60,
      durationSec: 7200,
      playing: true,
      waiting: false,
      mode: 'direct',
      aac: false,
      audioLang: 'en',
      subtitleLang: 'FR',
    });
  });

  it('names the language the player gives for a download', () => {
    Object.assign(stage.engine, { offline: true, localAudio: [{ language: 'de' }] });

    openPlayer({ localUri: FILE });

    expect(part('beat').snapshot().audioLang).toBe('de');
  });

  it('names no language it does not know', () => {
    stage.engine.audioIndex = 9;

    openPlayer();

    expect(part('beat').snapshot()).toMatchObject({
      audioLang: undefined,
      subtitleLang: undefined,
    });
  });

  it.each([
    ['master', 'night', true],
    ['master', 'off', false],
    ['direct', 'night', false],
  ])('says a %s with the filter %s is transcoded: %s', (mode, filter, aac) => {
    Object.assign(stage.engine, { mode, filter });

    openPlayer();

    expect(part('beat').snapshot().aac).toBe(aac);
  });
});

describe('a player that stops', () => {
  it.each([
    ['Time for bed', 'Time for bed'],
    ['  ', 'player.stoppedDefault'],
  ])('shows what the admin said ("%s")', (message, shown) => {
    openPlayer();

    act(() => part('beat').terminate(message));
    fireEvent.click(screen.getAllByRole('button', { name: 'player.back' })[0] ?? document.body);

    expect(screen.getByText(shown)).toBeTruthy();
    expect(trail).toEqual(['shutdown', 'shutdown', 'back']);
  });

  it('says why it failed and tries again where it was', () => {
    Object.assign(stage.engine, { failed: true, failure: { kind: 'missing', detail: 'gone' } });
    openPlayer();

    fireEvent.click(screen.getByRole('button', { name: 'error.retry' }));

    expect(screen.getByText('player.streamMissing')).toBeTruthy();
    expect(screen.getByText('gone')).toBeTruthy();
    expect(trail).toEqual(['recheck', 'retry at 60']);
  });

  it('says a stream cut from its server is offline, leads to the downloads and tries again', () => {
    Object.assign(stage.engine, { failed: true, failure: { kind: 'network', detail: '-1009' } });
    openPlayer();

    fireEvent.click(screen.getByRole('button', { name: 'offline.downloads' }));
    fireEvent.click(screen.getByRole('button', { name: 'error.retry' }));

    expect(screen.getByText('offline.noticeTitle')).toBeTruthy();
    expect(screen.queryByText('-1009')).toBeNull();
    expect(trail).toEqual(['recheck', 'replace /downloads', 'recheck', 'retry at 60']);
  });

  it('says a stream is offline, whatever stopped it, with the server out of reach', () => {
    stage.reachable = false;
    Object.assign(stage.engine, { failed: true, failure: { kind: 'server' } });

    openPlayer();

    expect(screen.getByText('offline.playHint')).toBeTruthy();
  });

  it('says why a download failed, server or not', () => {
    stage.reachable = false;
    Object.assign(stage.engine, { failed: true, failure: { kind: 'unsupported' } });

    openPlayer({ localUri: FILE });

    expect(screen.getByText('player.fileUnreadable')).toBeTruthy();
    expect(trail).toEqual([]);
  });
});

describe('leaving the player', () => {
  it('goes back from the video when it is not full screen', () => {
    openPlayer();

    act(() => part('video').onBack());

    expect(trail).toEqual(['shutdown', 'back']);
  });

  it('only leaves full screen from a full-screen video', () => {
    Object.assign(stage.presentation, { fullscreen: true });
    openPlayer();

    act(() => part('video').onBack());

    expect(trail).toEqual(['collapse']);
  });

  it('silences the player before a swipe takes the screen away, once', () => {
    openPlayer();

    act(() => stage.leave());
    act(() => stage.leave());

    expect(trail).toEqual(['shutdown', 'leave']);
  });

  it('closes on the page a link of the details opens', () => {
    openPlayer();

    act(() => part('details').onLeave('/person/7'));

    expect(trail).toEqual(['shutdown', 'dismiss to /person/7']);
  });

  it('closes on the page of somebody on screen', () => {
    stage.onScreen = { data: { cast: [ADA], songs: [] }, onPerson: () => undefined };
    openPlayer();

    act(() => part('scenes').onPerson?.(ADA));

    expect(trail).toEqual(['shutdown', 'dismiss to /person/Ada%20Moreau']);
  });

  it('closes once a television took the title', () => {
    openPlayer();

    act(() => part('cast').onHanded());

    expect(trail).toEqual(['shutdown', 'back']);
  });

  it('plays a related title in its place', () => {
    openPlayer();

    act(() => part('details').onPlay(NEXT));

    expect(trail).toEqual(['shutdown', `replace /player/${NEXT.id}`]);
  });
});

describe('the end of the title', () => {
  it.each([
    ['plays what follows', () => Promise.resolve(NEXT), ['shutdown', `replace /player/${NEXT.id}`]],
    ['goes back when nothing follows', () => Promise.resolve(null), ['back']],
    ['goes back when it cannot be asked', () => Promise.reject(new Error('offline')), ['back']],
  ])('%s', async (_what, following, expected) => {
    stage.following = following;
    stage.engine.endedNonce = 1;

    openPlayer();
    await settle();
    await settle();

    expect(trail).toEqual(expected);
  });

  it('is acted on once', async () => {
    stage.engine.endedNonce = 1;
    const { again } = openPlayer();
    await settle();
    stage.engine = { ...stage.engine, endedNonce: 2 };

    again();
    await settle();

    expect(trail).toEqual(['back']);
  });

  it('is not acted on once another title was asked for', async () => {
    const { again } = openPlayer();
    act(() => part('details').onPlay(NEXT));
    trail.length = 0;
    stage.engine = { ...stage.engine, endedNonce: 1 };

    again();
    await settle();

    expect(trail).toEqual([]);
  });
});

describe('the panels over the player', () => {
  it('leaves the picture to a window of its own', () => {
    openPlayer();
    Object.assign(part('video').ref ?? {}, { current: { startPip: () => trail.push('pip') } });

    part('transport').onPip?.();

    expect(trail).toContain('pip');
  });

  it('opens who is on screen from the line under the title, and closes it', () => {
    stage.onScreen = { data: { cast: [ADA], songs: [] } };
    openPlayer();
    render(onScreen(part('details').scene));
    const before = part('scenes').visible;

    fireEvent.click(screen.getByRole('button', { name: /^On screen/ }));
    const opened = { ...part('scenes') };
    act(() => part('scenes').onClose());

    expect(before).toBe(false);
    expect(opened).toMatchObject({ visible: true, cur: 60, onPerson: undefined });
    expect(part('scenes').visible).toBe(false);
  });

  it('opens the settings from the header, and closes them', () => {
    openPlayer();
    const before = part('sheet').visible;

    act(() => part('header').onSettings?.());
    const opened = { ...part('sheet') };
    act(() => part('sheet').onClose());

    expect(before).toBe(false);
    expect(opened).toMatchObject({ visible: true, initialView: 'menu' });
    expect(part('sheet').visible).toBe(false);
  });

  it.each([
    ['audio', 'audio'],
    [undefined, 'menu'],
  ] as const)('opens the sheet from the video on %s', (asked, view) => {
    openPlayer();

    act(() => part('video').onOpenSheet(asked));

    expect(part('sheet')).toMatchObject({ visible: true, initialView: view });
  });

  it('opens and closes the televisions, from the header or the video', () => {
    openPlayer();

    act(() => part('header').onCast?.());
    const fromHeader = part('cast').visible;
    act(() => part('cast').onClose());
    const closed = part('cast').visible;
    act(() => part('video').onCast?.());

    expect([fromHeader, closed, part('cast').visible]).toEqual([true, false, true]);
    expect(part('cast').positionMs()).toBe(60_000);
  });

  it('shows and hides the statistics from the sheet and from their own close', () => {
    openPlayer();

    act(() => part('sheet').onToggleStats());
    const shown = part('video').statsOn;
    act(() => part('video').onToggleStats());

    expect(shown).toBe(true);
    expect(part('video').statsOn).toBe(false);
  });

  it('fills the screen on a pinch', () => {
    openPlayer();

    act(() => part('video').onZoom(true));

    expect(part('video').fill).toBe(true);
  });
});
