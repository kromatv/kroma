// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useTokenLink } from './use-token-link.hook';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => () => undefined }));

it('redeems nothing for an address with no token', async () => {
  const redeem = vi.fn(async () => undefined);
  const { result } = renderHook(() => useTokenLink(undefined, async () => ({ valid: true })));

  await act(() => result.current.run(redeem, 'failed'));

  expect(redeem).not.toHaveBeenCalled();
  expect(result.current).toMatchObject({ status: 'invalid', busy: false, error: null });
});

it('redeems the token of the link', async () => {
  const redeem = vi.fn(async (_token: string) => undefined);
  const { result } = renderHook(() => useTokenLink('t1', async () => ({ valid: true })));

  await act(() => result.current.run(redeem, 'failed'));

  expect(redeem).toHaveBeenCalledExactlyOnceWith('t1');
  expect(result.current.status).toBe('done');
});
