import { describe, expect, it } from 'vitest';
import type { Overlay } from './lib/nav';
import { chromeMetrics, panelGeometry } from './lib/metrics';
import { PEEK_HEIGHT, PEEK_TITLE_HEIGHT, type UpNextData } from './parts/up-next-sheet';
import { chromeState, hasUpNext } from './player-chrome-state';

const NOTHING = { nextEpisodes: [], recommendations: [] };
const ONE = [{ id: 'a', title: 'A' }];

interface Setup {
  overlay: Overlay;
  revealed: boolean;
  over: boolean;
  nextCard: boolean;
  width: number;
  height: number;
  transportHeight: number;
  tv: boolean;
  upNext: UpNextData;
}

const WATCHING: Setup = {
  overlay: null,
  revealed: true,
  over: false,
  nextCard: false,
  width: 1920,
  height: 1080,
  transportHeight: 140,
  tv: false,
  upNext: { nextEpisodes: ONE, recommendations: [] },
};

function state(setup: Partial<Setup> = {}) {
  const now = { ...WATCHING, ...setup };
  const { width, height, tv, transportHeight, upNext, over, nextCard } = now;
  return chromeState({
    nav: now,
    upNext,
    over,
    nextCard,
    layout: {
      stageSize: { width, height },
      metrics: chromeMetrics(['play'], { width, height, tv }),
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
      peek: PEEK_HEIGHT,
      bottomInset: PEEK_HEIGHT,
      introLift: PEEK_HEIGHT + 140 + 24,
      cueClearance: PEEK_HEIGHT + 140 + 24,
    });
  });

  it('stand on a peek as much taller as the chrome is on a television', () => {
    expect(state({ tv: true }).peek).toBe(195);
  });

  it('stand on the foot of the stage with nothing up next', () => {
    expect(state({ upNext: NOTHING })).toMatchObject({
      shown: true,
      peek: 0,
      bottomInset: 28,
      cueClearance: 28 + 140 + 24,
    });
  });

  it('stand on the foot of the stage while the next episode counts down over the peek', () => {
    expect(state({ nextCard: true })).toMatchObject({
      shown: true,
      peek: 0,
      bottomInset: 28,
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
      peek: 0,
      introLift: 56,
      cueClearance: 0,
    });
  });

  it('show a line of titles only where the picture keeps its room', () => {
    const needed = PEEK_HEIGHT + 140 + 26 + 44 + 120;

    expect(state({ height: needed }).peek).toBe(PEEK_HEIGHT);
    expect(state({ height: needed - 1 }).peek).toBe(PEEK_TITLE_HEIGHT);
    expect(state({ height: 0 }).peek).toBe(PEEK_HEIGHT);
  });

  it('show the title alone down to the last stage it fits on', () => {
    const needed = PEEK_TITLE_HEIGHT + 140 + 26 + 44;

    const peeks = [needed, needed - 1, 1].map((height) => state({ height }).peek);

    expect(peeks).toEqual([PEEK_TITLE_HEIGHT, 0, 0]);
  });

  it('show the title of the sheet on a phone on its side, and nothing on less', () => {
    const { bottomInset, peek } = state({ width: 844, height: 342 });

    const docked = state({ width: 390, height: 220 });

    expect([peek, bottomInset]).toEqual([PEEK_TITLE_HEIGHT, PEEK_TITLE_HEIGHT]);
    expect(docked.peek).toBe(0);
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
