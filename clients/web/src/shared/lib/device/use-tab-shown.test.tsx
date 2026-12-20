import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useTabShown } from '#web/shared/lib/device/use-tab-shown.hook';

function Shown() {
  return useTabShown() ? 'shown' : 'hidden';
}

describe('useTabShown', () => {
  it('reads the tab as shown while the page is drawn ahead of the browser', () => {
    expect(renderToString(<Shown />)).toBe('shown');
  });
});
