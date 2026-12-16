import { describe, expect, it } from 'vitest';
import { cinematicFrame } from './cinematic-frame';

const desktop = { pageWidth: 1183, side: 40, top: 36 };

describe('the cinematic hero frame', () => {
  it("runs over the page's own side and top padding, and sets its copy back in by the side", () => {
    expect(cinematicFrame(desktop)).toMatchObject({
      marginHorizontal: -40,
      marginTop: -36,
      paddingHorizontal: 40,
    });
  });

  it('stands at most 680 tall on a wide page, with 120 above its copy', () => {
    expect(cinematicFrame(desktop)).toMatchObject({ minHeight: 680, paddingTop: 106 });
    expect(cinematicFrame({ ...desktop, pageWidth: 1600 })).toMatchObject({
      minHeight: 680,
      paddingTop: 120,
    });
  });

  it('follows the width of a page in between', () => {
    expect(cinematicFrame({ ...desktop, pageWidth: 900 })).toMatchObject({
      minHeight: 522,
      paddingTop: 81,
    });
  });

  it('stands at least 420 tall on a narrow page, with 72 above its copy', () => {
    expect(cinematicFrame({ pageWidth: 640, side: 0, top: 0 })).toMatchObject({
      minHeight: 420,
      paddingTop: 72,
    });
  });
});
