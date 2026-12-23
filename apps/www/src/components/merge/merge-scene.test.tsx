// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MergeScene } from './merge-scene.component';
import { deviceByHand } from '#site/lib/device.fixture';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';

vi.mock('#site/components/merge/live-merge.component', () => ({ LiveMerge: () => <p>merged</p> }));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  deviceByHand();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MergeScene', () => {
  it('is seven programs that become KROMA, as a picture and then live', async () => {
    const { enter } = watchByHand();
    render(<MergeScene />);
    expect(screen.getByRole('img', { name: m.home_one_container_scene() })).toBeDefined();
    expect(screen.queryByText('merged')).toBeNull();

    act(() => enter());

    expect(await screen.findByText('merged')).toBeDefined();
  });
});
