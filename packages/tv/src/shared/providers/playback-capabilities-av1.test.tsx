// @vitest-environment jsdom
import { capabilities } from '@kromatv/core';
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PlaybackCapabilitiesProvider, usePlaybackCapabilities } from './playback-capabilities';

vi.mock('@kromatv/core', async (original) => {
  const core = await original<typeof import('@kromatv/core')>();
  return { ...core, capabilities: () => ({ ...core.capabilities(), av1: true }) };
});

const seen = vi.fn();

function Reader() {
  seen(usePlaybackCapabilities().av1);
  return null;
}

const shellSaying = (answer: { av1?: boolean }) => (
  <PlaybackCapabilitiesProvider {...answer}>
    <Reader />
  </PlaybackCapabilitiesProvider>
);

it('takes a no from the shell over the yes of the browser under it', () => {
  expect(capabilities().av1).toBe(true);

  render(shellSaying({ av1: false }));

  expect(seen).toHaveBeenLastCalledWith(false);
});

it('follows the shell when its answer changes', () => {
  const { rerender } = render(shellSaying({ av1: false }));

  rerender(shellSaying({}));

  expect(seen).toHaveBeenLastCalledWith(true);
});
