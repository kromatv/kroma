// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { ErrorView } = await import('./states.component');

afterEach(cleanup);

describe('a screen whose server failed to answer', () => {
  it('says something went wrong, why, and asks again on a press', () => {
    const retry = vi.fn();
    render(
      <ErrorView message="Le serveur ne répond pas." retryLabel="Réessayer" onRetry={retry} />,
    );

    fireEvent.click(screen.getByText('Réessayer'));

    expect(screen.getByText('error.serverTitle')).toBeTruthy();
    expect(screen.getByText('Le serveur ne répond pas.')).toBeTruthy();
    expect(retry).toHaveBeenCalledOnce();
  });

  it('offers no retry when it has no label for one', () => {
    render(<ErrorView message="Le serveur ne répond pas." onRetry={vi.fn()} />);

    expect(screen.queryByRole('button')).toBeNull();
  });
});
