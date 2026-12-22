// @vitest-environment jsdom

import type { PlaybackCapabilities } from '@kromatv/core';
import { I18nProvider } from '@kromatv/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

const NO_HDR = { hdr10: false, hdr10Plus: false, dolbyVision: false, hlg: false };

const LAPTOP: PlaybackCapabilities = {
  hevc: false,
  hevc10bit: false,
  h264: true,
  h26410bit: false,
  av1: false,
  vp9: true,
  hdr: NO_HDR,
  audio: {
    aac: true,
    ac3: false,
    eac3: false,
    dts: false,
    truehd: false,
    flac: true,
    opus: true,
    mp3: true,
    vorbis: true,
  },
  source: 'videoElement',
};

const device = vi.hoisted(() => ({ capabilities: vi.fn() }));

vi.mock('@kromatv/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core')>()),
  capabilities: device.capabilities,
}));

const { CapabilityChip } = await import('./capability-chip.component');

const chip = (
  <I18nProvider locale="en">
    <CapabilityChip />
  </I18nProvider>
);

const badges = () => screen.getAllByText(/./).map((badge) => badge.textContent);

afterEach(cleanup);

it('says a device without H.265 has none, and names nothing else', () => {
  device.capabilities.mockReturnValue(LAPTOP);

  render(chip);

  expect(badges()).toEqual(['H.265 ✕']);
});

it('names each HDR system and AV1 on a device that plays them', () => {
  const hdr = { ...NO_HDR, hdr10: true, dolbyVision: true, hlg: true };
  device.capabilities.mockReturnValue({ ...LAPTOP, hevc: true, av1: true, hdr });

  render(chip);

  expect(badges()).toEqual(['H.265 OK', 'HDR10', 'Dolby Vision', 'HLG', 'AV1']);
});

it('promises nothing before the page runs on the device', () => {
  device.capabilities.mockReturnValue({ ...LAPTOP, hevc: true });

  const html = renderToString(chip);

  expect(html).toContain('H.265 ✕');
});
