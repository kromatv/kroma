// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PageHeader, PageTitleContext } from './page-header.component';

afterEach(cleanup);

const users = (count: number) => (
  <PageHeader.Root>
    <PageHeader.Title suffix={`${count}`} icon="user">
      Users of {'KROMA'}
    </PageHeader.Title>
  </PageHeader.Root>
);

it('tells the shell its words, once for as long as they stay the same', () => {
  const tell = vi.fn();
  const { rerender } = render(<PageTitleContext value={tell}>{users(1)}</PageTitleContext>);

  rerender(<PageTitleContext value={tell}>{users(2)}</PageTitleContext>);

  expect(tell.mock.calls).toEqual([['Users of KROMA']]);
});
