// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { onScreen } from '#ui/testing';
import { SeekBar, type SeekBarProps } from './seek-bar.component';

afterEach(cleanup);

// The one face this pins: an engine's forward buffer, drawn between the
// playhead and where it reaches. It is a percentage inset, so it survives the
// track being laid out at any width, which is what a jsdom render never gives.
function draw(over: Partial<SeekBarProps> = {}, { remote }: { remote?: boolean } = {}) {
  return render(
    onScreen(
      <>
        {remote ? <Focusable label="Above" autoFocus onPress={() => {}} /> : null}
        <SeekBar
          cur={0}
          dur={100}
          bufEnd={null}
          seekPreview={null}
          chapters={[]}
          tileAt={() => null}
          elapsed="0:00"
          total="1:40"
          endsAt=""
          onScrub={() => {}}
          onScrubCommit={() => {}}
          onActivate={() => {}}
          onNudge={() => {}}
          onFocus={() => {}}
          onBlur={() => {}}
          {...over}
        />
      </>,
      { remote },
    ),
  );
}

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function bar(bufEnd: number | null, cur = 0) {
  const { container } = draw({ bufEnd, cur });
  return [...container.querySelectorAll<HTMLElement>('*')]
    .map((el) => el.style.right)
    .filter((right) => right.endsWith('%'));
}

describe('the forward buffer on the track', () => {
  it('reaches as far as the engine says it holds', () => {
    // 40 of 100 seconds buffered leaves 60% of the track bare.
    expect(bar(40)).toContain('60%');
  });

  it('draws nothing where the engine has no buffered range to report', () => {
    // libVLC and AVPlay answer null: a zero-length fill would read as measured.
    // The one inset left is the PLAYED fill, which every track has.
    expect(bar(null)).toEqual(['100%']);
    expect(bar(40)).toEqual(['60%', '100%']);
  });

  it('never reaches past the end of the track', () => {
    expect(bar(500)).toContain('0%');
  });
});

describe('the times above the track', () => {
  it('prints the times by default', () => {
    expect(draw().container.textContent).toContain('1:40');
  });

  it('leaves them out when the host prints them itself', () => {
    expect(draw({ labels: 'none' }).container.textContent).not.toContain('1:40');
  });
});

describe('the seek bar on the navigator', () => {
  it('reports the focus it takes', () => {
    const onFocus = vi.fn();
    draw({ onFocus }, { remote: true });

    press('ArrowDown');

    expect(onFocus).toHaveBeenCalled();
  });

  it('steps through the film on Left and Right instead of moving the focus', () => {
    const onNudge = vi.fn();
    draw({ onNudge }, { remote: true });

    press('ArrowDown');
    press('ArrowRight');
    press('ArrowLeft');

    expect(onNudge.mock.calls).toEqual([[1], [-1]]);
  });
});

describe('the chapters on the track', () => {
  const chapters = [
    { startMs: 0, endMs: 30_000, title: 'Intro', kind: 'intro' as const },
    { startMs: 30_000, endMs: 100_000, title: 'The heist', kind: 'chapter' as const },
  ];

  it('names the chapter under the playhead in the preview the remote raises', () => {
    draw({ chapters, cur: 42 }, { remote: true });

    press('ArrowDown');

    expect(document.body.textContent).toContain('The heist');
    expect(document.body.textContent).toContain('0:42');
  });

  it('names nothing in a preview over a bar with no chapters', () => {
    draw({ cur: 42 }, { remote: true });

    press('ArrowDown');

    expect(document.body.textContent).not.toContain('The heist');
  });
});
