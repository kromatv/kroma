// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { contentRoot, onScreen } from '#ui/testing';
import { SeekPreview } from './seek-preview.component';

const TILE = 200;

function shiftOf(centre: number, trackWidth: number) {
  const { container } = render(
    onScreen(
      <SeekPreview
        sec={75}
        name=""
        centre={centre}
        trackWidth={trackWidth}
        tileAt={() => null}
        scale={1}
      />,
    ),
  );
  return contentRoot(container).style.transform;
}

describe('the preview above the seek bar', () => {
  it('stands over the point it previews', () => {
    expect(shiftOf(500, 1000)).toBe(`translateX(${500 - TILE / 2}px)`);
  });

  it('stays inside the track at either end', () => {
    expect(shiftOf(10, 1000)).toBe('translateX(0px)');
    expect(shiftOf(990, 1000)).toBe(`translateX(${1000 - TILE}px)`);
  });

  it('follows the point on a track too narrow to hold it', () => {
    expect(shiftOf(30, 150)).toBe(`translateX(${30 - TILE / 2}px)`);
  });

  it('waits at the start until the track has a width', () => {
    expect(shiftOf(500, 0)).toBe(`translateX(${-TILE / 2}px)`);
  });
});
