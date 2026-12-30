import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { BrokenPage } from './broken-page.component';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: string }) => <a href={to}>{children}</a>,
}));

it('says the page did not load, and offers to load it again or to go home', () => {
  const reload = vi.fn();
  vi.stubGlobal('location', { href: 'https://kroma.tv/download', reload });
  render(<BrokenPage />);

  fireEvent.click(screen.getByRole('button', { name: 'Reload the page' }));

  expect(screen.getByRole('heading', { name: 'This page did not load' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Back to the home page' })).toBeTruthy();
  expect(reload).toHaveBeenCalledOnce();
});
