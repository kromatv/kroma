import { moduleHost } from '__SDK__/testing';
import { act, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import __PAGE__ from './__SLUG__-page';

it('shows what the server answers', async () => {
  const host = moduleHost({ 'GET /hello': { answer: 'hi' } });

  await act(async () => render(<__PAGE__ />, host));

  expect(screen.getByText('page.hello {"answer":"hi"}')).toBeTruthy();
});
