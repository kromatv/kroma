// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageHeader } from './page-header.component';

const router = vi.hoisted(() => ({ back: vi.fn(), canGoBack: () => true, replace: vi.fn() }));

vi.mock('expo-router', () => ({ useRouter: () => router }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the app page header', () => {
  it('names the page beside the way back', () => {
    render(<PageHeader title="Genres" />);

    expect(screen.getByText('Genres')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'common.back' })).toBeTruthy();
  });

  it('holds only the way back for a page that draws its own title', () => {
    render(<PageHeader />);

    fireEvent.click(screen.getByRole('button', { name: 'common.back' }));

    expect(router.back).toHaveBeenCalledOnce();
    expect(document.body.textContent).toBe('');
  });
});
