import { describe, expect, it } from 'vitest';
import type { Overlay } from './lib/nav';
import { chromeMetrics, panelGeometry } from './lib/metrics';
import { PEEK_HEIGHT, type UpNextData } from './parts/up-next-sheet';
import { chromeState, hasUpNext } from './player-chrome-state';

const NOTHING = { nextEpisodes: [], recommendations: [] };
const ONE = [{ id: 'a', title: 'A' }];

interface Setup {
  overlay: Overlay;
  revealed: boolean;
  over: boolean;
  width: number;
  height: number;
  transportHeight: number;
  upNext: UpNextData;
}

const WATCHING: Setup = {
  overlay: null,
  revealed: true,
  over: false,
  width: 1920,
  height: 1080,
  transportHeight: 140,
  upNext: { nextEpisodes: ONE, recommendations: [] },
};

function state(setup: Partial<Setup> = {}) {
  const now = { ...WATCHING, ...setup };
  const { width, height, transportHeight, upNext, over } = now;
  return chromeState({
    nav: now,
    upNext,
    over,
    layout: {
      stageSize: { width, height },
      metrics: chromeMetrics(['play'], width, height),
      panel: panelGeometry(width),
      transportHeight,
    },
  });
}

describe('hasUpNext', () => {
  it('is true for episodes or recommendations, and false for neither', () => {
    expect(hasUpNext({ nextEpisodes: ONE, recommendations: [] })).toBe(true);
    expect(hasUpNext({ nextEpisodes: [], recommendations: ONE })).toBe(true);
    expect(hasUpNext(NOTHING)).toBe(false);
  });
});

describe('the controls and the up-next peek', () => {
  it('stand on the peek, with the skip pill and the cues above them', () => {
    expect(state()).toMatchObject({
      shown: true,
      peekVisible: true,
      bottomInset: PEEK_HEIGHT,
      introLift: PEEK_HEIGHT + 140 + 24,
      cueClearance: PEEK_HEIGHT + 140 + 24,
    });
  });

  it('stand on the foot of the stage with nothing up next', () => {
    expect(state({ upNext: NOTHING })).toMatchObject({
      shown: true,
      peekVisible: false,
      bottomInset: 28,
      cueClearance: 28 + 140 + 24,
    });
  });

  it('count on the drawn height until the transport measured itself', () => {
    expect(state({ upNext: NOTHING, transportHeight: 0 }).cueClearance).toBe(28 + 164 + 24);
  });

  it.each([
    ['the chrome is hidden', { revealed: false }],
    ['a panel is open', { overlay: 'audio' }],
    ['the end screen is up', { over: true }],
  ] as const)('are away while %s, and the skip pill comes down', (_, setup) => {
    expect(state(setup)).toMatchObject({
      shown: false,
      peekVisible: false,
      introLift: 56,
      cueClearance: 0,
    });
  });

  it('keep the peek on a stage that holds it to the pixel, and on one not measured yet', () => {
    const needed = PEEK_HEIGHT + 140 + 72;

    expect(state({ height: needed }).peekVisible).toBe(true);
    expect(state({ height: needed - 1 }).peekVisible).toBe(false);
    expect(state({ height: 0 }).peekVisible).toBe(true);
  });
});

describe('the open panel', () => {
  it.each([
    ['settings', 'menu'],
    ['audio', 'audio'],
    ['subtitles', 'subtitles'],
    ['chapters', 'chapters'],
  ] as const)('opens the settings for %s, on %s, beside a smaller picture', (overlay, view) => {
    expect(state({ overlay })).toMatchObject({
      sheetOpen: false,
      settingsOpen: true,
      settingsShrink: true,
      settingsView: view,
    });
  });

  it('covers a stage too narrow for both, and leaves the picture its size', () => {
    expect(state({ overlay: 'settings', width: 390 })).toMatchObject({
      settingsOpen: true,
      settingsShrink: false,
    });
  });

  it('leaves the settings closed for the up-next sheet, and for no panel', () => {
    const closed = { settingsOpen: false, settingsShrink: false, settingsView: 'menu' };

    expect(state({ overlay: 'sheet' })).toMatchObject({ ...closed, sheetOpen: true });
    expect(state()).toMatchObject({ ...closed, sheetOpen: false });
  });
});
