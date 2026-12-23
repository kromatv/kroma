// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { onScreen } from '#ui/testing';
import { UpNextCard } from './up-next-card.component';

const FILM = { id: 'dune', title: 'Dune', subtitle: '2021', categoryLabel: 'Film' };

describe('a card of the up-next sheet', () => {
  it('hands over its film when it is pressed', () => {
    const onActivate = vi.fn();
    render(onScreen(<UpNextCard item={FILM} onActivate={onActivate} />));

    fireEvent.click(screen.getByRole('button', { name: 'Dune' }));

    expect(onActivate).toHaveBeenCalledWith(FILM);
    expect(screen.getByText('2021')).toBeTruthy();
    expect(screen.getByText('Film')).toBeTruthy();
  });

  it('is a picture and no button while the sheet is parked', () => {
    render(onScreen(<UpNextCard item={FILM} onActivate={vi.fn()} interactive={false} />));

    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('writes the title alone for a film with nothing else to say', () => {
    const { container } = render(
      onScreen(<UpNextCard item={{ id: 'dune', title: 'Dune' }} onActivate={vi.fn()} />),
    );

    expect(container.textContent).toBe('Dune');
  });
});
