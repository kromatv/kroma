// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHAPTERS, fakeController } from '#ui/components/organisms/player/player.fixture';
import { declared, onScreen, writtenSize } from '#ui/testing';
import { SettingsPanel } from './settings-panel.component';
import { controller, panelProps } from './settings-panel.fixture';

afterEach(cleanup);

const ENGINES = [
  { id: 'html', label: 'Browser' },
  { id: 'avplay', label: 'AVPlay' },
];

const rows = () =>
  [...document.querySelectorAll('[role="button"], [role="switch"]')]
    .map((row) => row.getAttribute('aria-label'))
    .filter((name) => name !== 'Close');

const lengthOf = (el: Element, property: string) =>
  Number.parseFloat(declared(el, property) ?? '') || 0;

const startOf = (el: Element | null): number =>
  el === null
    ? 0
    : lengthOf(el, 'padding-left') + lengthOf(el, 'margin-left') + startOf(el.parentElement);

const open = (over: Parameters<typeof panelProps>[0]) =>
  render(onScreen(<SettingsPanel {...panelProps(over)} />));

function scrolls(el: Element | null): boolean {
  return el !== null && (declared(el, 'overflow-y') === 'auto' || scrolls(el.parentElement));
}

describe('the menu of the player settings', () => {
  it('lists every setting in the order it is read', () => {
    open({
      controller: fakeController({ engines: ENGINES, engineId: 'html' }),
      chapters: CHAPTERS,
      ambient: { mode: 'high', choose: vi.fn() },
      onReport: vi.fn(),
    });

    expect(rows()).toEqual([
      'Chapters',
      'Quality',
      'Playback engine',
      'Audio track',
      'Audio filters',
      'Subtitles',
      'Subtitle appearance',
      'Ambient light',
      'Speed',
      'Statistics',
      'Report a problem',
    ]);
  });

  it('keeps its title out of what scrolls', () => {
    open({});

    expect([scrolls(screen.getByText('Settings')), scrolls(screen.getByText('Quality'))]).toEqual([
      false,
      true,
    ]);
  });

  it('names a page that a row opened in smaller letters than the menu, over two lines at most', () => {
    open({});
    const menu = writtenSize(screen.getByText('Settings'));

    fireEvent.click(screen.getByLabelText('Subtitle appearance'));
    const page = screen.getByText('Subtitle appearance');

    expect([menu, writtenSize(page)]).toEqual([38, 28]);
    expect(declared(page, '-webkit-line-clamp')).toBe('2');
  });

  it('starts its rows on the line of its title', () => {
    open({});

    expect(startOf(screen.getByLabelText('Quality'))).toBe(startOf(screen.getByText('Settings')));
  });

  it('keeps to what every player has when nothing else is offered', () => {
    open({ controller: controller({ rateSupported: false }) });

    expect(rows()).toEqual([
      'Quality',
      'Audio track',
      'Subtitles',
      'Subtitle appearance',
      'Statistics',
    ]);
  });

  it('puts the controls the row had no room for first, under their own heading', () => {
    open({ overflow: ['next', 'subtitles', 'volume', 'rewind', 'forward'], onControl: vi.fn() });

    expect(rows().slice(0, 5)).toEqual([
      'Next episode',
      'Mute',
      'Back 10 s',
      'Forward 10 s',
      'Quality',
    ]);
    expect(screen.getByText('Controls')).toBeTruthy();
  });

  it('says what each setting stands at', () => {
    open({
      controller: fakeController({
        engines: ENGINES,
        engineId: 'avplay',
        audioFilter: 'night',
        subtitleIndex: 1,
        rate: 1.25,
      }),
      ambient: { mode: 'high', choose: vi.fn() },
    });

    expect(screen.getByLabelText('Quality').textContent).toContain('Auto · 2160p HEVC');
    expect(screen.getByLabelText('Playback engine').textContent).toContain('AVPlay');
    expect(screen.getByLabelText('Audio track').textContent).toContain('TrueHD 7.1');
    expect(screen.getByLabelText('Audio filters').textContent).toContain('Night mode');
    expect(screen.getByLabelText('Subtitles').textContent).toContain('French');
    expect(screen.getByLabelText('Ambient light').textContent).toContain('High');
    expect(screen.getByLabelText('Speed').textContent).toContain('1.25×');
  });

  it('reads off, normal and nothing where a setting was never changed', () => {
    open({});

    expect(screen.getByLabelText('Subtitles').textContent).toBe('SubtitlesOff');
    expect(screen.getByLabelText('Speed').textContent).toBe('SpeedNormal');
    expect(screen.getByLabelText('Audio track').textContent).toBe('Audio track');
  });

  it.each([
    [{ title: '  ', language: 'fra' }, 'French'],
    [{ title: null, language: null }, 'Unknown'],
  ])('names an audio track without a title of its own: %o', (track, name) => {
    open({
      controller: controller({
        audioTracks: [{ index: 0, codec: 'ac3', channels: 2, default: true, ...track }],
        audioIndex: 0,
      }),
    });

    expect(screen.getByLabelText('Audio track').textContent).toBe(`Audio track${name}`);
  });

  it('draws a muted player on the mute switch', () => {
    open({ controller: controller({ muted: true }), overflow: ['volume'], onControl: vi.fn() });

    expect(screen.getByLabelText('Mute').getAttribute('aria-checked')).toBe('true');
  });

  it('flips the statistics in place', () => {
    const onToggleStats = vi.fn();
    open({ onToggleStats, statsOn: true });

    fireEvent.click(screen.getByLabelText('Statistics'));

    expect(onToggleStats).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Statistics').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Settings')).toBeTruthy();
  });
});

describe('the frame of the player settings', () => {
  it('closes on a press beside the panel', () => {
    const onClose = vi.fn();
    open({ onClose });

    fireEvent.click(screen.getByLabelText('Close'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lets the picture take the presses while the panel leaves', () => {
    const { rerender } = open({ shown: true });
    const beside = screen.getByLabelText('Close');
    expect(declared(beside, 'pointer-events')).toBe('auto');

    rerender(onScreen(<SettingsPanel {...panelProps({ shown: false })} />));

    expect(declared(beside, 'pointer-events')).toBe('none');
  });

  it('is as wide as it is told, and leaves the rest to the picture', () => {
    open({ width: 420 });

    expect(declared(screen.getByLabelText('Close'), 'right')).toBe('420px');
  });

  it('grows a way out of its own once it covers the picture', () => {
    const onClose = vi.fn();
    open({ covers: true, onClose });

    const [, inTheTitle] = screen.getAllByLabelText('Close');
    fireEvent.click(inTheTitle ?? document.body);

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
