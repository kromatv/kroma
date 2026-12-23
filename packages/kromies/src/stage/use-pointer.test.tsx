// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { perform } from './theatre.fixture';
import { usePointer } from './use-pointer.hook';

const seen = vi.fn();

function Watcher() {
  const pointer = usePointer();
  return <group onUpdate={() => seen(pointer.current)} />;
}

describe('usePointer', () => {
  it('is straight ahead until the pointer moves', async () => {
    await perform(<Watcher />);

    expect(seen).toHaveBeenLastCalledWith([0, 0]);
  });
});
