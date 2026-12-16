// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Fakes {
  serverUrl: string | null;
  client: object | null;
  clientFor: ReturnType<typeof vi.fn>;
  resolve: ReturnType<typeof vi.fn>;
  buzz: ReturnType<typeof vi.fn>;
}

const app = vi.hoisted((): Fakes => ({
  serverUrl: null,
  client: null,
  clientFor: vi.fn(),
  resolve: vi.fn(),
  buzz: vi.fn(),
}));

const BEACON = vi.hoisted(() => ({ browse: vi.fn() }));

vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ serverUrl: app.serverUrl, client: app.client }),
}));
vi.mock('#mobile/components/sign-in-hooks', () => ({ useClientCache: () => app.clientFor }));
vi.mock('@kromatv/lan-beacon', () => ({ lanBeacon: BEACON }));
vi.mock('expo-haptics', () => ({
  notificationAsync: app.buzz,
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

const { useMobileAppPlatform } = await import('./app-platform.hook');

beforeEach(() => {
  vi.clearAllMocks();
  app.clientFor.mockReturnValue({ media: { artwork: { resolve: app.resolve } } });
  app.resolve.mockImplementation((path: string) => `https://nas.local${path}`);
  app.buzz.mockResolvedValue(undefined);
});

describe('the phone platform the shared screens read', () => {
  it('resolves an image against the server the session is on', () => {
    app.serverUrl = 'https://nas.local';

    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.imageUrl('/api/images/google.svg')).toBe(
      'https://nas.local/api/images/google.svg',
    );
    expect(app.clientFor).toHaveBeenCalledWith('https://nas.local');
  });

  it('has no address for an image before a server is chosen', () => {
    app.serverUrl = null;

    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.imageUrl('/api/images/google.svg')).toBeNull();
    expect(app.clientFor).not.toHaveBeenCalled();
  });

  it('hands over the signed-in client', () => {
    app.client = { signedIn: true };

    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.client).toBe(app.client);
  });

  it('has no client before a sign-in', () => {
    app.client = null;

    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.client).toBeNull();
  });

  it('looks for televisions on the link with the phone beacon', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    expect(result.current.lan).toBe(BEACON);
  });

  it('answers a television signing in with a success buzz', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    result.current.feedback?.('granted');

    expect(app.buzz).toHaveBeenCalledWith('success');
  });

  it('answers a refused sign-in with a warning buzz', () => {
    const { result } = renderHook(() => useMobileAppPlatform());

    result.current.feedback?.('refused');

    expect(app.buzz).toHaveBeenCalledWith('warning');
  });

  it('keeps the same platform while nothing it reads has changed', () => {
    const { result, rerender } = renderHook(() => useMobileAppPlatform());
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });
});
