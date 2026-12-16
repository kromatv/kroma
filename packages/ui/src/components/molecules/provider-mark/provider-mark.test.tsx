// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Icon } from '#ui/components/atoms/icon';
import { declared, onScreen } from '#ui/testing';
import { ProviderMark, type ProviderMarkProps } from './provider-mark.component';

const LOGO = 'https://kroma.test/api/auth/logos/keycloak/mark.svg';
const CLEAR = 'rgba(0, 0, 0, 0)';

function painted(node: Element | null): boolean {
  for (let at = node?.parentElement; at; at = at.parentElement) {
    const fill = declared(at, 'backgroundColor');
    if (fill && fill !== CLEAR) {
      return true;
    }
  }
  return false;
}

function show(props: ProviderMarkProps) {
  const { container } = render(onScreen(<ProviderMark {...props} />));
  return { art: container.querySelector('img'), glyph: container.querySelector('svg') };
}

function drawn(name: 'key' | 'home'): string | undefined {
  const { container } = render(onScreen(<Icon name={name} size={18} />));
  return container.querySelector('svg')?.outerHTML;
}

afterEach(cleanup);

describe('ProviderMark', () => {
  it('draws its icon when it has no logo', () => {
    const { art, glyph } = show({ icon: 'home', src: null });

    expect(art).toBeNull();
    expect(glyph?.outerHTML).toBe(drawn('home'));
  });

  it('draws a key for an icon the kit has no glyph for', () => {
    expect(show({ icon: 'not-a-glyph' }).glyph?.outerHTML).toBe(drawn('key'));
  });

  it('sets its logo on a white tile', () => {
    const { art } = show({ icon: 'home', src: LOGO });

    expect(art?.getAttribute('src')).toBe(LOGO);
    expect(painted(art)).toBe(true);
  });

  it('draws a plain logo on the surface it sits on', () => {
    const { art } = show({ icon: 'home', src: LOGO, plain: true });

    expect(art?.getAttribute('src')).toBe(LOGO);
    expect(painted(art)).toBe(false);
  });
});
