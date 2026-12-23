// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DayBar } from '#status/components/day-bar.component';
import { NOON, renderIn } from '#status/test-support';

const GREEN = '#5FBF8F';

function drawn(down: number) {
  const day = { from: NOON - 86_400, to: NOON, watched: 86_400, down };
  const { container } = renderIn(
    'en',
    <DayBar day={day} isChosen={false} onPoint={() => undefined} />,
  );
  return container.innerHTML;
}

describe('DayBar', () => {
  it('is all green for a day without an outage', () => {
    expect(drawn(0)).toContain(GREEN);
    expect(drawn(0)).not.toContain('#F2685C');
  });

  it.each([
    [1, 'h-1/3'],
    [599, 'h-1/3'],
    [600, 'h-2/3'],
    [3599, 'h-2/3'],
  ])('puts coral under the green for %i seconds down', (down, height) => {
    expect(drawn(down)).toContain(GREEN);
    expect(drawn(down)).toContain(`${height} rounded`);
  });

  it('has no green left from an hour on', () => {
    expect(drawn(3600)).toContain('h-full rounded');
    expect(drawn(3600)).not.toContain(GREEN);
  });
});
