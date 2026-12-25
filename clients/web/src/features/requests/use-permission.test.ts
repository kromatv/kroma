// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

let user: { permissions: string[] } | null = null;

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => ({ user }) }));

const { usePermission } = await import('./use-permission.hook');

const holds = (permission: Parameters<typeof usePermission>[0]) =>
  renderHook(() => usePermission(permission)).result.current;

afterEach(() => {
  user = null;
});

describe('a permission', () => {
  it('is held by someone it was given to', () => {
    user = { permissions: ['requests.manage'] };

    expect(holds('requests.manage')).toBe(true);
    expect(holds('library.manage')).toBe(false);
  });

  it('is refused while nobody is signed in', () => {
    expect(holds('requests.manage')).toBe(false);
  });
});
