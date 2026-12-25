import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RouteLeaveGuard } from './route-leave-guard.component';

const useBlocker = vi.hoisted(() => vi.fn());
vi.mock('@tanstack/react-router', () => ({ useBlocker }));

const ask = vi.fn();

function blocks(from: string, to: string): boolean | Promise<boolean> {
  const [{ shouldBlockFn }] = useBlocker.mock.lastCall ?? [];
  return shouldBlockFn({ current: { pathname: from }, next: { pathname: to } });
}

describe('leaving a console page', () => {
  it.each([true, false])('is held up only by changes not saved yet: %s', (unsaved) => {
    render(<RouteLeaveGuard unsaved={unsaved} ask={ask} />);

    expect(useBlocker).toHaveBeenLastCalledWith(
      expect.objectContaining({ disabled: !unsaved, enableBeforeUnload: unsaved }),
    );
  });

  it('waits for the answer, and goes on once the person agrees', async () => {
    render(<RouteLeaveGuard unsaved ask={ask} />);

    ask.mockResolvedValueOnce(true);
    expect(await blocks('/admin/users', '/admin/network')).toBe(false);
    ask.mockResolvedValueOnce(false);
    expect(await blocks('/admin/users', '/admin/network')).toBe(true);
  });

  it('asks nothing when only the search of the same page changes', async () => {
    render(<RouteLeaveGuard unsaved ask={ask} />);

    expect(await blocks('/admin/users', '/admin/users')).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });
});
