import { describe, expect, it, vi } from 'vitest';
import { openShop } from './open-shop';

const PAGE = 'https://checkout.example.org/c/1';

function browser(tab: { opener: unknown } | null) {
  const window = { open: vi.fn(() => tab), location: { assign: vi.fn() } };
  vi.stubGlobal('window', window);
  return window;
}

describe('openShop', () => {
  it('opens the page in a tab that cannot reach back', () => {
    const tab = { opener: 'the console' };
    const { open, location } = browser(tab);

    openShop(PAGE);

    expect(open).toHaveBeenCalledWith(PAGE, '_blank');
    expect(tab.opener).toBeNull();
    expect(location.assign).not.toHaveBeenCalled();
  });

  it('goes to the page itself when the browser refuses the tab', () => {
    const { location } = browser(null);

    openShop(PAGE);

    expect(location.assign).toHaveBeenCalledWith(PAGE);
  });
});
