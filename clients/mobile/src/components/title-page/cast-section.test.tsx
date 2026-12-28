import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ media: { artwork: { resolve: () => null } } }),
}));

const { CastSection } = await import('./cast-section.component');

const actor = (name: string) => ({ name, character: 'Himself' });

it('names who directed the title, who plays in it and who else made it', () => {
  render(
    <CastSection
      cast={[actor('Al Pacino')]}
      crew={[
        { name: 'Art Linson', job: 'Producer' },
        { name: 'Michael Mann', job: 'Director' },
      ]}
    />,
  );

  expect(screen.getAllByText(/^(Al|Art|Michael) /).map((name) => name.textContent)).toEqual([
    'Michael Mann',
    'Al Pacino',
    'Art Linson',
  ]);
  expect(screen.getByText('person.role.producer')).toBeTruthy();
});

it('stops at eighteen people, the crew among them', () => {
  const cast = Array.from({ length: 30 }, (_, place) => actor(`Person ${place}`));

  render(<CastSection cast={cast} crew={[{ name: 'Art Linson', job: 'Producer' }]} />);

  expect(screen.getAllByText(/^Person \d+$/)).toHaveLength(17);
  expect(screen.getByText('Art Linson')).toBeTruthy();
});

it('is not there when nobody is credited', () => {
  const { container } = render(<CastSection cast={null} crew={[]} />);

  expect(container.textContent).toBe('');
});
