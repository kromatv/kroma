import { afterEach, describe, expect, it, vi } from 'vitest';

let user: { permissions: string[] } | null = null;

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => ({ user }) }));

const { usePermission } = await import('./use-permission.hook');

afterEach(() => {
  user = null;
});

describe('a permission', () => {
  it('is held by someone it was given to', () => {
    user = { permissions: ['requests.manage'] };

    expect(usePermission('requests.manage')).toBe(true);
    expect(usePermission('library.manage')).toBe(false);
  });

  it('is refused while nobody is signed in', () => {
    expect(usePermission('requests.manage')).toBe(false);
  });
});
