import { ItemId } from '@kromatv/client/media';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';
import type { CardModel } from './cards';

const push = vi.hoisted(() => vi.fn());

vi.mock('@kromatv/app', () => ({ posterWidth: () => 120 }));
vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('./title-menu/title-menu.component', () => ({
  TitleMenu: ({ title, lift, children }: Readonly<PhoneTitleMenuProps>) => (
    <section aria-label={'name' in title ? title.name : undefined} data-lift={lift}>
      {children(undefined)}
    </section>
  ),
}));
vi.mock('./fade-image.component', () => ({ FadeImage: () => null }));

const { PosterCard } = await import('./cards');

const ALIEN: CardModel = {
  key: 'itm_1',
  title: 'Alien',
  subtitle: '1979',
  poster: null,
  route: '/item/itm_1',
};
const HELD: CardModel = {
  ...ALIEN,
  held: { kind: 'movie', id: ItemId.parse('itm_1'), name: 'Alien' },
};

describe('a poster on the phone', () => {
  it('names its title to a screen reader, though no word is drawn on it', () => {
    render(<PosterCard card={ALIEN} width={120} />);
    const poster = screen.getByRole('button', { name: 'Alien, 1979' });

    fireEvent.click(poster);

    expect(screen.queryByText('Alien')).toBeNull();
    expect(push).toHaveBeenCalledWith('/item/itm_1');
  });

  it('says that the title was seen', () => {
    render(<PosterCard card={{ ...ALIEN, watched: true }} width={120} />);

    expect(screen.getByRole('button', { name: 'Alien, 1979, content.watched' })).toBeTruthy();
  });

  it.each([
    ['with its name under it, on the ground of the page', true, 'page'],
    ['alone, as it stands', false, 'bare'],
  ])('is lifted %s', (_how, labelled, lift) => {
    render(<PosterCard card={HELD} width={120} labelled={labelled} />);

    expect(screen.getByRole('region', { name: 'Alien' }).dataset.lift).toBe(lift);
  });

  it('holds no menu when its title is not in the library', () => {
    render(<PosterCard card={ALIEN} width={120} labelled />);

    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByText('Alien')).toBeTruthy();
  });
});
