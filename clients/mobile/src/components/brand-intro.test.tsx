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

    render(<BrandIntro onBegin={vi.fn()} />);

    expect(isPageOpen()).toBe(now[2]);
  });

  it('opens onto the page once it is drawn', () => {
    phone.quiet.mockReturnValueOnce(true);
    const onBegin = vi.fn();

    render(<BrandIntro onBegin={onBegin} />);

    expect(phone.intro.mock.lastCall?.[0]).toMatchObject({ isAppReady: true, onBegin });
  });

  it('is gone once it is over', () => {
    render(<BrandIntro onBegin={vi.fn()} />);
    const { onDone } = phone.intro.mock.lastCall?.[0] ?? {};
    phone.intro.mockClear();

    act(() => onDone?.());

    expect(phone.intro).not.toHaveBeenCalled();
  });
});
