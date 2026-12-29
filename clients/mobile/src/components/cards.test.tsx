import { ItemId } from '@kromatv/client/media';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ title, lift, children }: Readonly<PhoneTitleMenuProps>) => (
    <section aria-label={'name' in title ? title.name : undefined} data-lift={lift}>
      {children(undefined)}
    </section>
  ),
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('./fade-image.component', () => ({ FadeImage: () => null }));

const { PosterCard } = await import('./cards');

const DUNE = {
  key: 'itm_1',
  title: 'Dune',
  poster: null,
  route: '/item/itm_1',
  held: { kind: 'movie', id: ItemId.parse('itm_1'), name: 'Dune' },
} as const;

it.each([
  ['with its name under it, on the ground of the page', true, 'page'],
  ['alone, as it stands', false, 'bare'],
])('lifts a held poster %s', (_how, labelled, lift) => {
  render(<PosterCard card={DUNE} width={120} labelled={labelled} />);

  expect(screen.getByRole('region', { name: 'Dune' }).dataset.lift).toBe(lift);
});

it('holds no menu for a poster whose title is not in the library', () => {
  render(<PosterCard card={{ ...DUNE, held: undefined }} width={120} labelled />);

  expect(screen.queryByRole('region')).toBeNull();
  expect(screen.getByText('Dune')).toBeTruthy();
});
