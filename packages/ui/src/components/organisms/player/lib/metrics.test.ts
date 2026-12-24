import { describe, expect, it } from 'vitest';
import { TV_FLAGS, WEB_FLAGS } from '#ui/components/organisms/player/types';
import { gutter } from '#ui/core/tokens';
import {
  BAR_BUTTON,
  barButton,
  CARD_MARGIN,
  CLUSTER_GAP,
  CONTROL_SIZE,
  chromeMetrics,
  GUTTER,
  isTransport,
  MIN_SCALE,
  PANEL_FRACTION,
  PANEL_MAX,
  PANEL_MIN,
  panelGeometry,
  px,
  ROW_GAP,
  shortStage,
  sideGutter,
  TRANSPORT_GAP,
  TV_SCALE,
  VOLUME_RAIL,
} from './metrics';
import { controlOrder } from './nav';

const WEB = controlOrder({ ...WEB_FLAGS, cast: true }, true);
const TV = controlOrder(TV_FLAGS, true);

// Computed the long way round so the test does not restate `chromeMetrics`' own
// arithmetic.
function designWidth(
  controls: readonly ReturnType<typeof controlOrder>[number][],
  { rail = true, clusters = 1 } = {},
): number {
  const width = (ids: typeof controls, gap: number) =>
    ids.reduce(
      (sum, id) => sum + CONTROL_SIZE[id] + (id === 'volume' && rail ? VOLUME_RAIL : 0),
      0,
    ) +
    Math.max(0, ids.length - 1) * gap;
  return (
    GUTTER * 2 +
    width(
      controls.filter((id) => isTransport(id)),
      TRANSPORT_GAP,
    ) +
    ROW_GAP * 2 +
    width(
      controls.filter((id) => !isTransport(id)),
      CLUSTER_GAP,
    ) *
      clusters
  );
}

// `cast` outlives `audio` and `subtitles` (already rows of the settings
// panel), which outlive `pip`.
const widthOf = (id: (typeof WEB)[number]) => {
  for (let w = 240; w <= 1400; w += 2) {
    if (chromeMetrics(WEB, { width: w }).controls.includes(id)) {
      return w;
    }
  }
  return Number.POSITIVE_INFINITY;
};

describe('chromeMetrics', () => {
  it('draws the design at full size on a stage as wide as a television', () => {
    expect(chromeMetrics(TV, { width: 1920 })).toMatchObject({
      scale: 1,
      controls: TV,
      rail: true,
    });
    expect(chromeMetrics(WEB, { width: 1920 })).toMatchObject({
      scale: 1,
      controls: WEB,
      rail: true,
    });
  });

  it('never scales above the design, however wide the window', () => {
    expect(chromeMetrics(WEB, { width: 5120 }).scale).toBe(1);
  });

  it('shrinks the row rather than letting the cluster reach the transport', () => {
    const needed = designWidth(WEB);
    const tight = chromeMetrics(WEB, { width: needed - 200 });
    expect(tight.scale).toBeLessThan(1);
    expect(tight.scale).toBeGreaterThanOrEqual(MIN_SCALE);
    expect(tight.controls).toEqual(WEB);
    expect(tight.rail).toBe(true);
    expect(needed * tight.scale).toBeLessThanOrEqual(needed - 200);
  });

  it('keeps a control set that fits at full size at full size', () => {
    const width = designWidth(TV) + 10;
    expect(chromeMetrics(TV, { width }).scale).toBe(1);
    expect(chromeMetrics(WEB, { width }).scale).toBeLessThan(1);
  });

  it('gives up the volume rail before it gives up size', () => {
    // One pixel under what the full row needs at the floor.
    const railless = chromeMetrics(WEB, { width: Math.round(designWidth(WEB) * MIN_SCALE) - 1 });
    expect(railless.rail).toBe(false);
    expect(railless.controls).toEqual(WEB);
    expect(railless.scale).toBeGreaterThan(MIN_SCALE);
  });

  it('sheds controls instead of shrinking past the touch-target floor', () => {
    const phone = chromeMetrics(WEB, { width: 390 });
    expect(phone.scale).toBeGreaterThanOrEqual(MIN_SCALE);
    // 44pt is the smallest tappable circle.
    expect(px(phone.scale, CONTROL_SIZE.subtitles)).toBeGreaterThanOrEqual(44);
    expect(phone.controls).toContain('play');
    expect(phone.controls).toContain('fullscreen');
    expect(phone.controls).not.toContain('pip');
    expect(designWidth(phone.controls, phone) * phone.scale).toBeLessThanOrEqual(390);
  });

  it('reports every shed control, so the panel can offer it', () => {
    for (const w of [1920, 900, 700, 600, 500, 420, 360, 280]) {
      const m = chromeMetrics(WEB, { width: w });
      const missing = WEB.filter((id) => !m.controls.includes(id));
      expect(m.overflow).toEqual(missing.filter((id) => id !== 'settings'));
      expect(missing.includes('settings')).toBe(m.settingsInBar);
    }
    expect(chromeMetrics(WEB, { width: 1920 }).overflow).toEqual([]);
    const railless = chromeMetrics(WEB, { width: Math.round(designWidth(WEB) * MIN_SCALE) - 1 });
    expect(railless.rail).toBe(false);
    expect(railless.overflow).toEqual([]);
    expect(chromeMetrics(WEB, { width: 390 }).overflow).toContain('cast');
    expect(chromeMetrics(WEB, { width: 390 }).overflow).toContain('pip');
  });

  it('stands the settings in the top bar on a phone, and in the row from a tablet on', () => {
    const phone = chromeMetrics(WEB, { width: 599 });
    const tablet = chromeMetrics(WEB, { width: 600 });

    expect([phone.settingsInBar, tablet.settingsInBar]).toEqual([true, false]);
    expect(phone.controls).not.toContain('settings');
    expect(tablet.controls).toContain('settings');
    expect(chromeMetrics(WEB, { width: 1 }).settingsInBar).toBe(true);
  });

  it('keeps as much room before the transport of a phone as after it', () => {
    for (let w = 360; w < 600; w += 1) {
      const m = chromeMetrics(WEB, { width: w });
      expect(designWidth(m.controls, { rail: m.rail, clusters: 2 }) * m.scale).toBeLessThanOrEqual(
        w,
      );
    }
  });

  it('gives up the centring of the narrowest phone before its skips', () => {
    const narrow = chromeMetrics(WEB, { width: 320 });

    expect(narrow.controls).toEqual(['rewind', 'play', 'forward', 'fullscreen']);
    expect(narrow.rail).toBe(false);
  });

  it('sheds the controls the panel reaches before the ones it does not', () => {
    expect(widthOf('cast')).toBeLessThan(widthOf('subtitles'));
    expect(widthOf('subtitles')).toBeLessThan(widthOf('audio'));
    expect(widthOf('audio')).toBeLessThan(widthOf('pip'));
  });

  it('keeps the row on one line at every width, down to a phone', () => {
    for (let w = 260; w <= 1920; w += 1) {
      const m = chromeMetrics(WEB, { width: w });
      expect(designWidth(m.controls, m) * m.scale).toBeLessThanOrEqual(w);
      expect(m.scale).toBeGreaterThanOrEqual(MIN_SCALE);
      expect(m.controls).toContain('play');
    }
  });

  it('quantizes the scale so a window drag does not re-lay-out per pixel', () => {
    const needed = designWidth(WEB);
    const steps = new Set<number>();
    for (let w = Math.round(needed * MIN_SCALE); w < needed; w += 1) {
      steps.add(chromeMetrics(WEB, { width: w }).scale);
    }
    expect(steps.size).toBeLessThanOrEqual(1 + Math.ceil((1 - MIN_SCALE) / 0.02));
    for (const scale of steps) {
      expect(scale).toBeGreaterThanOrEqual(MIN_SCALE);
    }
  });

  it('reports the cluster width at the scale it will be drawn at', () => {
    const design = chromeMetrics(WEB, { width: 1920 });
    expect(design.scale).toBe(1);
    const tight = chromeMetrics(WEB, { width: 900 });
    expect(tight.scale).toBeLessThan(1);
    // 900 is still wide enough for the whole row, so only the scale differs.
    expect(tight.controls).toEqual(design.controls);
    expect(tight.rail).toBe(design.rail);
    expect(tight.clusterWidth).toBe(Math.round(design.clusterWidth * tight.scale));
  });

  it('survives a stage it has not been measured on yet', () => {
    // Width 0 is the first frame, before the stage has measured; it must not
    // flash a shed row.
    expect(chromeMetrics(WEB, { width: 0 })).toMatchObject({ scale: 1, controls: WEB, rail: true });
  });

  it('shrinks the controls of a stage too short for them under the top bar', () => {
    const tall = chromeMetrics(WEB, { width: 430, height: 553 });

    const short = chromeMetrics(WEB, { width: 430, height: 224 });

    expect([tall.scale, short.scale]).toEqual([0.92, 0.82]);
    expect(short.controls).toEqual(tall.controls);
  });

  it('never shrinks them past the touch target, however short the stage', () => {
    expect(chromeMetrics(WEB, { width: 375, height: 100 }).scale).toBe(MIN_SCALE);
  });

  it('keeps the scale of the width where the height asks for less', () => {
    expect(chromeMetrics(WEB, { width: 390, height: 250 }).scale).toBe(
      chromeMetrics(WEB, { width: 390 }).scale,
    );
  });
});

describe('chromeMetrics on a television', () => {
  it('draws the row larger, with every control', () => {
    const { scale, controls, overflow } = chromeMetrics(TV, {
      width: 1920,
      height: 1080,
      tv: true,
    });

    expect([scale, controls, overflow]).toEqual([TV_SCALE, TV, []]);
  });

  it('draws it larger before the stage is measured', () => {
    expect(chromeMetrics(TV, { width: 0, tv: true }).scale).toBe(TV_SCALE);
  });

  it.each([
    ['too narrow', { width: 800, height: 1080 }],
    ['too short', { width: 1920, height: 300 }],
  ])('goes by the rules of a window on a stage %s for it', (_, stage) => {
    expect(chromeMetrics(TV, { ...stage, tv: true })).toEqual(chromeMetrics(TV, stage));
  });

  it('keeps the safe margin of a television from the sides', () => {
    expect([sideGutter(TV_SCALE), sideGutter(1)]).toEqual([gutter.tv, GUTTER]);
  });

  it('grows the buttons of the top bar, which nothing shrinks', () => {
    expect([barButton(TV_SCALE), barButton(MIN_SCALE)]).toEqual([57, BAR_BUTTON]);
  });
});

describe('panelGeometry', () => {
  it('keeps the design 44% (capped) on a stage with room for it', () => {
    expect(panelGeometry(1920)).toEqual({ width: PANEL_MAX, covers: false });
    expect(panelGeometry(1400).width).toBe(1400 * PANEL_FRACTION);
    expect(panelGeometry(1400).covers).toBe(false);
  });

  it('holds a readable floor rather than shrinking with the stage', () => {
    // 44% of 800 is 352, which set the menu's labels one letter per line.
    expect(panelGeometry(800).width).toBe(PANEL_MIN);
  });

  it('takes the whole stage, and stops shrinking the picture, on a phone', () => {
    const phone = panelGeometry(390);
    expect(phone.width).toBe(390);
    expect(phone.covers).toBe(true);
  });

  it('covers the stage rather than leaving the card no width at all', () => {
    // The band where a non-covering panel plus the card's margins used to leave
    // the picture a negative width, clamped to a scale of 0.
    for (const stage of [526, 540, 548, 600, 650]) {
      const panel = panelGeometry(stage);
      const card = stage - panel.width - CARD_MARGIN * 2;
      expect(panel.covers || card > 0, `stage ${stage}`).toBe(true);
    }
  });

  it('leaves a picture worth looking at whenever it does not cover', () => {
    // Below a fifth of the stage the picture is a postage stamp.
    for (const stage of [700, 834, 960, 1400, 1920, 2560]) {
      const panel = panelGeometry(stage);
      if (panel.covers) {
        continue;
      }
      const card = stage - panel.width - CARD_MARGIN * 2;
      expect(card / stage, `stage ${stage}`).toBeGreaterThanOrEqual(0.2);
    }
  });

  it('covers rather than leaving a slit of film beside it', () => {
    // 420 of a 500 stage is a panel with 80px of picture next to it: take it all.
    const narrow = panelGeometry(500);
    expect(narrow.covers).toBe(true);
    expect(narrow.width).toBe(500);
    expect(panelGeometry(834)).toEqual({ width: PANEL_MIN, covers: false });
  });

  it('never overflows the stage it is drawn on', () => {
    for (const width of [320, 390, 500, 700, 834, 1024, 1280, 1920, 3440]) {
      expect(panelGeometry(width).width).toBeLessThanOrEqual(width);
    }
  });

  it('survives a stage it has not been measured on yet', () => {
    expect(panelGeometry(0)).toEqual({ width: PANEL_MAX, covers: false });
  });
});

describe('px', () => {
  it('rounds, so two circles of the same size are the same size', () => {
    expect(px(0.78, 56)).toBe(44);
    expect(px(1, 56)).toBe(56);
  });
});

describe('shortStage', () => {
  it('is a phone, upright with the picture inline or on its side', () => {
    expect(shortStage(219, 1)).toBe(true);
    expect(shortStage(390, 1)).toBe(true);
  });

  it('is never a tablet, a desktop window or a television', () => {
    expect(shortStage(820, 1)).toBe(false);
    expect(shortStage(900, 0.8)).toBe(false);
    expect(shortStage(1080, 1)).toBe(false);
  });

  it('measures the stage in the chrome scale', () => {
    expect(shortStage(500, 1)).toBe(true);
    expect(shortStage(500, 0.78)).toBe(false);
  });

  it('keeps the full card on a stage it has not measured yet', () => {
    expect(shortStage(0, 1)).toBe(false);
  });
});
