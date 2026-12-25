import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const push = vi.hoisted(() => vi.fn());

vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ media: { artwork: { resolve: () => null } } }),
}));

const { CastRail, GenreChips } = await import('./detail.component');

const credited = (name: string) => ({ name, character: 'Himself', profileUrl: null });

describe('the genres of a title', () => {
  it('open the page of the genre pressed', () => {
    render(<GenreChips meta={{ genres: ['Crime', 'Drama'] }} />);

    fireEvent.click(screen.getByText('genre.drama'));

    expect(push).toHaveBeenCalledWith('/genre/18');
  });

  it('stop at four', () => {
    render(
      <GenreChips meta={{ genres: ['Crime', 'Drama', 'Action', 'Comedy', 'Horror', 'War'] }} />,
    );

    expect(screen.getAllByText(/^genre\./)).toHaveLength(4);
  });

  it('are left out for a title with none', () => {
    const { container } = render(<GenreChips meta={null} />);

    expect(container.textContent).toBe('');
  });
});

describe('the cast of a title', () => {
  it('opens the credits of the person pressed', () => {
    render(<CastRail cast={[credited('Al Pacino')]} />);

    fireEvent.click(screen.getByText('Al Pacino'));

    expect(push).toHaveBeenCalledWith('/person/Al%20Pacino');
  });

  it('stops at fifteen people', () => {
    const people = Array.from({ length: 20 }, (_, place) => credited(`Person ${place}`));

    render(<CastRail cast={people} />);

    expect(screen.getAllByText(/^Person \d+$/)).toHaveLength(15);
  });
});
