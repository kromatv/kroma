// @vitest-environment jsdom
import { type PublicUser, UserId } from '@kromatv/client/accounts';
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { pendingAnswer, sessionOf } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestClient } from '#web/shared/lib/providers/web-runtime.fixture';
import { AuthContext } from '#web/shared/lib/providers/auth-context';
import { useListedProfiles } from './use-listed-profiles.hook';

const named = (name: string): PublicUser => ({
  id: UserId.parse(name),
  username: name,
  hasPin: false,
});

function server() {
  const { promise, answer } = pendingAnswer<PublicUser[]>();
  return { auth: sessionOf(createWebTestClient({ accounts: { users: () => promise } })), answer };
}

it('drops the accounts of a server the gate no longer stands for', async () => {
  const before = server();
  const after = server();
  let auth = before.auth;
  const { result, rerender } = renderHook(() => useListedProfiles({ publicUserList: true }), {
    wrapper: ({ children }) => <AuthContext value={auth}>{children}</AuthContext>,
  });
  auth = after.auth;
  rerender();

  await act(async () => after.answer([named('ana')]));
  await act(async () => before.answer([named('ben')]));

  expect(result.current).toEqual([named('ana')]);
});
