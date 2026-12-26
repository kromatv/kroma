import type { KromaIntroProps } from '@kromatv/ui/intro';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const intro = vi.hoisted((): { props: KromaIntroProps | null } => ({ props: null }));

vi.mock('@kromatv/ui/intro', () => ({
  KromaIntro: (props: KromaIntroProps) => {
    intro.props = props;
    return <p>the film</p>;
  },
}));

const { BrandIntro } = await import('./brand-intro.component');

beforeEach(() => {
  intro.props = null;
});

describe('the brand film of a television', () => {
  it('waits for the first screen', () => {
    const { rerender } = render(<BrandIntro isAppReady={false} compat="ok" />);
    const before = intro.props?.isAppReady;

    rerender(<BrandIntro isAppReady compat="ok" />);

    expect(before).toBe(false);
    expect(intro.props?.isAppReady).toBe(true);
  });

  it('opens onto the page that asks for an update, which has no screen under it', () => {
    render(<BrandIntro isAppReady={false} compat="client-outdated" />);

    expect(intro.props?.isAppReady).toBe(true);
  });

  it('plays once in a launch', () => {
    const first = render(<BrandIntro isAppReady compat="ok" />);

    act(() => intro.props?.onDone());
    const second = render(<BrandIntro isAppReady compat="ok" />);

    expect(first.container.childElementCount).toBe(0);
    expect(second.container.childElementCount).toBe(0);
  });
});
