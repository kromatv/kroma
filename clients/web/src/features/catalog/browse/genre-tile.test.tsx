// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { declared } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { Animated } from 'react-native';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { showPages } from '#web/shared/lib/navigation/memory-router.fixture';
import { GenreTile } from './genre-tile.component';

// Two react-native-web facts this file is built on: it picks a mock Animated
// that never touches the driver when NODE_ENV is `test`, and it warns about the
// missing driver ONCE per module registry. So the env is put back to what a
// browser bundle sees before anything imports it, and nothing else in this file
// renders first.
vi.hoisted(() => {
  vi.stubEnv('NODE_ENV', 'development');
});

afterAll(() => {
  vi.unstubAllEnvs();
});

const GENRE = { slug: 'science-fiction', name: 'Science fiction', count: 12 };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Wall() {
  return (
    <I18nProvider locale="en">
      <GenreTile genre={GENRE} count="12 titles" backdrop={null} />
    </I18nProvider>
  );
}

const wall = () => showPages({ '/': Wall, '/genres/$id': Wall });

const art = () =>
  [...document.querySelectorAll<HTMLElement>('div')].find(
    (el) => declared(el, 'transition-property') === 'transform',
  );

const scaleOf = () => {
  const el = art();
  return el ? declared(el, 'transform') : undefined;
};

describe('the genre tile zooming under the pointer', () => {
  it('never asks a browser for the native driver it does not have', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    await wall();
    fireEvent.pointerOver(screen.getByLabelText('Science Fiction'));

    const said = [...warn.mock.calls, ...error.mock.calls].map((args) => String(args[0]));
    expect(said.filter((line) => line.includes('useNativeDriver'))).toEqual([]);
  });

  it('zooms the art on a CSS transition rather than a per-frame JS timing', async () => {
    const timing = vi.spyOn(Animated, 'timing');

    await wall();

    expect(timing).not.toHaveBeenCalled();
    expect(scaleOf()).toBe('scale(1)');
  });

  it('grows the art while the pointer is over the tile and lets it back down after', async () => {
    await wall();
    const tile = screen.getByLabelText('Science Fiction');

    fireEvent.pointerOver(tile);
    expect(scaleOf()).toBe('scale(1.05)');

    fireEvent.pointerOut(tile);
    expect(scaleOf()).toBe('scale(1)');
  });
});
