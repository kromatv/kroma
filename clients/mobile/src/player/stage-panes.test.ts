import { describe, expect, it } from 'vitest';
import { stagePanes } from './stage-panes';

const INSETS = { top: 44, right: 0, bottom: 20, left: 0 };

describe('a stage split at a fold that runs across the window', () => {
  const panes = stagePanes({
    fullscreen: false,
    fold: { x: 0, y: 433, width: 626, height: 24 },
    window: { width: 626, height: 890 },
    insets: INSETS,
    direction: 'ltr',
  });

  it('gives the picture the upright half below the status bar', () => {
    expect(panes.video).toEqual({ height: 389 });
  });

  it('starts the controls after the band', () => {
    expect(panes.pane).toEqual({ flex: 1, marginTop: 24 });
  });

  it('stacks the two halves and keeps the safe area', () => {
    expect(panes.stage).toMatchObject({
      flexDirection: 'column',
      paddingTop: 44,
      paddingBottom: 20,
    });
  });
});

describe('a stage split at a fold that runs down the window', () => {
  const fold = { x: 433, y: 0, width: 24, height: 626 };
  const window = { width: 890, height: 626 };
  const insets = { top: 0, right: 56, bottom: 0, left: 0 };

  it('gives the picture the left page in a left-to-right language', () => {
    const panes = stagePanes({ fullscreen: false, fold, window, insets, direction: 'ltr' });

    expect(panes.video).toEqual({ width: 433 });
    expect(panes.stage).toMatchObject({ flexDirection: 'row', paddingStart: 0, paddingEnd: 56 });
  });

  it('gives the picture the right page in a right-to-left language', () => {
    const panes = stagePanes({ fullscreen: false, fold, window, insets, direction: 'rtl' });

    expect(panes.video).toEqual({ width: 377 });
    expect(panes.stage).toMatchObject({ paddingStart: 56, paddingEnd: 0 });
  });

  it('starts the controls after the band', () => {
    const panes = stagePanes({ fullscreen: false, fold, window, insets, direction: 'ltr' });

    expect(panes.pane).toEqual({ flex: 1, marginStart: 24 });
  });
});

it('gives the picture no room rather than a negative one when the fold sits in the status bar', () => {
  const panes = stagePanes({
    fullscreen: false,
    fold: { x: 0, y: 30, width: 626, height: 24 },
    window: { width: 626, height: 890 },
    insets: INSETS,
    direction: 'ltr',
  });

  expect(panes.video).toEqual({ height: 0 });
});

describe('a stage on a flat screen', () => {
  const window = { width: 402, height: 874 };

  it('puts the controls under a picture as tall as its width allows', () => {
    const panes = stagePanes({
      fullscreen: false,
      fold: null,
      window,
      insets: INSETS,
      direction: 'ltr',
    });

    expect(panes).toEqual({
      inline: true,
      stage: { paddingTop: 44, paddingBottom: 20, paddingLeft: 0, paddingRight: 0 },
      video: { height: 226.125 },
      pane: null,
    });
  });

  it('keeps the picture clear of the column of system bars beside a closed iPhone Duo screen', () => {
    const panes = stagePanes({
      fullscreen: false,
      fold: null,
      window: { width: 466, height: 678 },
      insets: { top: 0, right: 84, bottom: 34, left: 0 },
      direction: 'ltr',
    });

    expect(panes.stage).toEqual({
      paddingTop: 0,
      paddingBottom: 34,
      paddingLeft: 0,
      paddingRight: 84,
    });
    expect(panes.video).toEqual({ height: 214.875 });
  });

  it('keeps the picture clear of the column when it stands on the left of the screen', () => {
    const panes = stagePanes({
      fullscreen: false,
      fold: null,
      window: { width: 466, height: 678 },
      insets: { top: 0, right: 0, bottom: 34, left: 84 },
      direction: 'ltr',
    });

    expect(panes.stage).toMatchObject({ paddingLeft: 84, paddingRight: 0 });
    expect(panes.video).toEqual({ height: 214.875 });
  });

  it('gives the picture the whole stage in fullscreen', () => {
    const panes = stagePanes({
      fullscreen: true,
      fold: null,
      window,
      insets: INSETS,
      direction: 'ltr',
    });

    expect(panes).toEqual({ inline: false, stage: {}, video: { flex: 1 }, pane: null });
  });

  it('splits at a fold even after a fullscreen press', () => {
    const panes = stagePanes({
      fullscreen: true,
      fold: { x: 0, y: 433, width: 626, height: 24 },
      window: { width: 626, height: 890 },
      insets: INSETS,
      direction: 'ltr',
    });

    expect(panes.pane).toEqual({ flex: 1, marginTop: 24 });
  });
});
