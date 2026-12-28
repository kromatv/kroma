// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useStartOver } from './start-over.hook';

const app = vi.hoisted(() => {
  const root = { index: 2, routes: [{ name: '(app)' }, { name: 'open' }, { name: 'join' }] };
  const state: { current: typeof root | undefined } = { current: root };
  const done: string[] = [];
  return {
    done,
    state,
    navigation: {
      getState: () => state.current,
      reset: ({ index, routes }: typeof root) =>
        done.push(`keeps ${routes.map(({ name }) => name).join()} at ${index}`),
    },
    router: { replace: (href: string) => done.push(`goes to ${href}`) },
  };
});

vi.mock('expo-router', () => ({
  useNavigation: () => app.navigation,
  useRouter: () => app.router,
}));

it('lets go of what is behind before it leaves, so that nothing behind wakes up', () => {
  const { result } = renderHook(useStartOver);

  result.current('/sign-in');

  expect(app.done).toEqual(['keeps join at 0', 'goes to /sign-in']);
});

it('goes straight there while the app has opened no screen yet', () => {
  app.done.length = 0;
  app.state.current = undefined;
  const { result } = renderHook(useStartOver);

  result.current('/sign-in');

  expect(app.done).toEqual(['goes to /sign-in']);
});
