import { render } from '@testing-library/react';
import { describe, expect, it, type Mock, vi } from 'vitest';
import { SealPush } from './seal-push.component';

interface Mocks {
  sealPush: Mock;
  client: object;
  push: object;
}

const mocks: Mocks = vi.hoisted(() => ({
  sealPush: vi.fn(),
  client: { name: 'client' },
  push: { name: 'web push' },
}));
vi.mock('@kromatv/client/notifications', () => ({ sealPush: mocks.sealPush }));
vi.mock('#web/shared/lib/device/push', () => ({ webPush: mocks.push }));
vi.mock('#web/shared/lib/providers/web-runtime', () => ({
  useWebRuntime: () => ({ client: mocks.client }),
}));

describe('SealPush', () => {
  it("seals this browser's pushes once, and lets a server that cannot be", () => {
    mocks.sealPush.mockRejectedValue(new Error('404'));

    const { rerender } = render(<SealPush />);
    rerender(<SealPush />);

    expect(mocks.sealPush).toHaveBeenCalledExactlyOnceWith(mocks.push, mocks.client);
  });
});
