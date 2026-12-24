// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { declared, onScreen } from '#ui/testing';
import { UpNextLine } from './up-next-line.component';

const FILM = { id: 'dune', title: 'Dune', subtitle: '2021', categoryLabel: 'Film' };

describe('a line of the up-next sheet', () => {
  it('hands over its film when it is pressed anywhere', () => {
    const onActivate = vi.fn();
    render(onScreen(<UpNextLine item={FILM} onActivate={onActivate} />));

    fireEvent.click(screen.getByRole('button', { name: 'Dune' }));

    expect(onActivate).toHaveBeenCalledWith(FILM);
    expect(screen.getByText('2021 · Film')).toBeTruthy();
  });

  it('is a picture and no button while the sheet is parked', () => {
    render(onScreen(<UpNextLine item={FILM} onActivate={vi.fn()} interactive={false} />));

    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('gives the title two lines beside the still, and its facts one', () => {
    render(onScreen(<UpNextLine item={FILM} onActivate={vi.fn()} />));
    const title = screen.getByText('Dune');
    const facts = screen.getByText('2021 · Film');

    expect(declared(title, '-webkit-line-clamp')).toBe('2');
    expect(declared(facts, 'white-space')).toBe('nowrap');
    expect(declared(title.parentElement ?? document.body, 'min-width')).toBe('0px');
  });

  it('writes the title alone for a film with nothing else to say', () => {
    const { container } = render(
      onScreen(<UpNextLine item={{ id: 'dune', title: 'Dune' }} onActivate={vi.fn()} />),
    );

    expect(container.textContent).toBe('Dune');
  });
});
