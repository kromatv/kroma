import type { KromaIntroProps } from '@kromatv/ui/intro';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({
  status: 'booting',
  areReadsBack: false,
  quiet: vi.fn((_page: { isOpen: boolean }) => false),
  intro: vi.fn((_props: KromaIntroProps) => null),
}));

vi.mock('@kromatv/ui/intro', () => ({ KromaIntro: phone.intro }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ status: phone.status }) }));
vi.mock('#mobile/lib/offline/offline', () => ({ useKeptReadsReady: () => phone.areReadsBack }));
vi.mock('#mobile/lib/quiet.hook', () => ({ useQuiet: phone.quiet }));

const { BrandIntro } = await import('./brand-intro.component');
const { BrandFilmProvider, useBrandFilm } = await import('#mobile/lib/brand-film');

const Notice = () => (useBrandFilm().isOver ? 'notice' : null);
const isPageOpen = () => phone.quiet.mock.lastCall?.[0].isOpen;

beforeEach(() => {
  phone.intro.mockClear();
});

describe('the brand film of the phone', () => {
  it.each([
    ['booting', true, false],
    ['signedIn', false, false],
    ['signedIn', true, true],
    ['signedOut', false, true],
  ])('with a session that is %s and kept reads back: %s, has a page to wait for: %s', (...now) => {
    [phone.status, phone.areReadsBack] = now;

    render(<BrandIntro onShown={vi.fn()} />, { wrapper: BrandFilmProvider });

    expect(isPageOpen()).toBe(now[2]);
  });

  it('opens onto the page once it is drawn', () => {
    phone.quiet.mockReturnValueOnce(true);

    render(<BrandIntro onShown={vi.fn()} />, { wrapper: BrandFilmProvider });

    expect(phone.intro.mock.lastCall?.[0].isAppReady).toBe(true);
  });

  it('keeps the splash screen until the intro covers the app', () => {
    phone.status = 'signedIn';
    const onShown = vi.fn();
    render(<BrandIntro onShown={onShown} />, { wrapper: BrandFilmProvider });
    const before = onShown.mock.calls.length;

    phone.intro.mock.lastCall?.[0].onShown?.();

    expect(before).toBe(0);
    expect(onShown).toHaveBeenCalledOnce();
  });

  it('keeps the splash screen until the session is known where the film cannot play', () => {
    phone.status = 'booting';
    const onShown = vi.fn();
    const { rerender } = render(<BrandIntro onShown={onShown} />, { wrapper: BrandFilmProvider });

    act(() => phone.intro.mock.lastCall?.[0].onDone());
    const before = onShown.mock.calls.length;
    phone.status = 'signedOut';
    rerender(<BrandIntro onShown={onShown} />);

    expect(before).toBe(0);
    expect(onShown).toHaveBeenCalledOnce();
  });

  it('is gone once it is over', () => {
    render(<BrandIntro onShown={vi.fn()} />, { wrapper: BrandFilmProvider });
    const { onDone } = phone.intro.mock.lastCall?.[0] ?? {};
    phone.intro.mockClear();

    act(() => onDone?.());

    expect(phone.intro).not.toHaveBeenCalled();
  });

  it('keeps what opens over the app for when it is over', () => {
    const { container } = render(
      <>
        <BrandIntro onShown={vi.fn()} />
        <Notice />
      </>,
      { wrapper: BrandFilmProvider },
    );
    const during = container.textContent;

    act(() => phone.intro.mock.lastCall?.[0].onDone());

    expect(during).toBe('');
    expect(container.textContent).toBe('notice');
  });
});
