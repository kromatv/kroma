// @vitest-environment jsdom

import { declared, layout, measuring } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { touch } from './gestures.fixture';

vi.mock('expo-image', () => ({
  Image: ({ source, style }: { source: { uri: string }; style: object }) => (
    <img alt="preview" src={source.uri} title={JSON.stringify(style)} />
  ),
}));
vi.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ style }: { style: { width: string }[] }) => (
    <span data-testid="played">{style.map((part) => part.width).join('')}</span>
  ),
}));

const { ScrubBar } = await import('./scrub-bar.component');

afterEach(cleanup);

const CHAPTERS = [
  { startMs: 0, endMs: 20_000, title: 'Opening' },
  { startMs: 20_000, endMs: 100_000, title: 'The heist' },
  { startMs: 100_000, endMs: 120_000, title: 'Past the end' },
];

const TILE = { sheet: 'sheet.jpg', x: 160, y: 90, tileW: 160, tileH: 90, sheetW: 800, sheetH: 180 };

type Bar = Partial<ComponentProps<typeof ScrubBar>>;

function scrubBar(props: Bar = {}) {
  const onSeek = vi.fn();
  const { container } = render(
    <ScrubBar cur={25} dur={100} buffered={50} onSeek={onSeek} {...props} />,
  );
  const bar = measuring(container);
  layout(bar, { width: 400 });
  return { bar, onSeek };
}

const knobOf = (bar: Element) => bar.lastElementChild ?? bar;
const loadedOf = (bar: Element) =>
  bar.querySelector('[data-testid="played"]')?.previousElementSibling;

function side(node: Element | null | undefined, property: string) {
  return node ? declared(node, property) : null;
}

describe('the bar at rest', () => {
  it('fills what was played and what is loaded, with the knob where the film is', () => {
    const { bar } = scrubBar();

    expect(screen.getByTestId('played').textContent).toBe('25%');
    expect(side(loadedOf(bar), 'width')).toBe('50%');
    expect(side(knobOf(bar), 'width')).toBe('14px');
    expect(side(knobOf(bar), 'left')).toBe('93px');
  });

  it('draws a smaller knob on the slim bar', () => {
    const { bar } = scrubBar({ compact: true });

    expect(side(knobOf(bar), 'width')).toBe('10px');
  });

  it.each([
    ['nothing while the length is unknown', { cur: 25, dur: 0, buffered: 50 }, '0%'],
    ['the whole bar past the end', { cur: 130, dur: 100, buffered: 140 }, '100%'],
  ])('fills %s', (_what, clock, filled) => {
    const { bar } = scrubBar(clock);

    expect(screen.getByTestId('played').textContent).toBe(filled);
    expect(side(loadedOf(bar), 'width')).toBe(filled);
  });

  it('marks where the chapters inside the film start', () => {
    scrubBar({ chapters: CHAPTERS });

    const ticks = [...(screen.getByTestId('played').parentElement?.children ?? [])].slice(2);

    expect(ticks.map((tick) => side(tick, 'left'))).toEqual(['20%']);
  });
});

describe('dragging along the bar', () => {
  it('previews the moment under the finger and seeks once it lifts', () => {
    const onScrubStart = vi.fn();
    const onScrubEnd = vi.fn();
    const { onSeek } = scrubBar({ chapters: CHAPTERS, onScrubStart, onScrubEnd });

    touch('pan', 'onBegin', { x: 100 });
    touch('pan', 'onUpdate', { x: 200 });
    const previewed = screen.queryByText('0:50');
    const chapter = screen.queryByText('The heist');
    touch('pan', 'onDeactivate', { x: 240 });
    touch('pan', 'onFinalize');

    expect(previewed).not.toBeNull();
    expect(chapter).not.toBeNull();
    expect(onSeek).toHaveBeenCalledExactlyOnceWith(60);
    expect(onScrubStart).toHaveBeenCalledOnce();
    expect(onScrubEnd).toHaveBeenCalledOnce();
    expect(screen.queryByText('0:50')).toBeNull();
  });

  it('drops the preview of a drag taken away, without seeking', () => {
    const { onSeek } = scrubBar();

    touch('pan', 'onBegin', { x: 200 });
    touch('pan', 'onFinalize');

    expect(screen.queryByText('0:50')).toBeNull();
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('grows the knob under the finger', () => {
    const { bar } = scrubBar({ compact: true });

    touch('pan', 'onBegin', { x: 200 });

    expect(side(knobOf(bar), 'width')).toBe('18px');
  });

  it.each([
    ['the start', -50, 0],
    ['the end', 900, 100],
  ])('stops at %s of the film', (_end, x, seconds) => {
    const { onSeek } = scrubBar();

    touch('pan', 'onDeactivate', { x });

    expect(onSeek).toHaveBeenCalledExactlyOnceWith(seconds);
  });

  it.each([
    ['the start', 0, '0px'],
    ['the middle', 200, '126px'],
    ['the end', 400, '252px'],
  ])('keeps the preview on the screen at %s', (_where, x, start) => {
    const { bar } = scrubBar();

    touch('pan', 'onBegin', { x });

    expect(side(bar.firstElementChild, 'left')).toBe(start);
  });

  it('shows the picture of the moment, scaled to the preview', () => {
    const tileFor = vi.fn(() => TILE);
    const { bar } = scrubBar({ tileFor });

    touch('pan', 'onBegin', { x: 200 });

    const picture = screen.getByRole('img', { name: 'preview' });
    expect(tileFor).toHaveBeenLastCalledWith(50);
    expect(picture.getAttribute('src')).toBe('sheet.jpg');
    expect(JSON.parse(picture.title)).toEqual({
      position: 'absolute',
      start: -148,
      top: -83.25,
      width: 740,
      height: 166.5,
    });
    expect(side(bar.firstElementChild?.firstElementChild, 'height')).toBe('83px');
  });

  it('shows the time alone without a picture of the moment', () => {
    scrubBar({ tileFor: () => null });

    touch('pan', 'onBegin', { x: 200 });

    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('0:50')).toBeTruthy();
  });
});

describe('tapping the bar', () => {
  it('seeks to the moment under the finger', () => {
    const { onSeek } = scrubBar();

    touch('tap', 'onDeactivate', { x: 300 });

    expect(onSeek).toHaveBeenCalledExactlyOnceWith(75);
  });

  it('leaves the film where it is when the tap is called off', () => {
    const { onSeek } = scrubBar();

    touch('tap', 'onDeactivate', { x: 300, canceled: true });

    expect(onSeek).not.toHaveBeenCalled();
  });
});
