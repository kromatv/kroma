// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Catalog } from '#site/lib/catalog';
import { toSiteCatalog } from '#site/lib/modules';
import { ModuleOrbit } from './module-orbit.component';

const { modules } = toSiteCatalog(
  Catalog.parse({
    modules: [
      { id: 'tv.kroma.torrents', icon: 'data:image/svg+xml;base64,AAA' },
      { id: 'tv.kroma.vpn' },
      { id: 'tv.kroma.whisper', icon: 'data:image/svg+xml;base64,BBB' },
    ],
  }),
);

describe('ModuleOrbit', () => {
  it('spreads the modules that have an icon evenly around the Kromie', () => {
    const { container } = render(<ModuleOrbit modules={modules}>Pop</ModuleOrbit>);

    const places = [...container.querySelectorAll('li')].map(({ style }) =>
      style.getPropertyValue('--at'),
    );

    expect(places).toEqual(['0deg', '180deg']);
    expect(container.textContent).toBe('Pop');
  });

  it('says nothing to a reader who hears the page', () => {
    const { container } = render(<ModuleOrbit modules={modules}>Pop</ModuleOrbit>);

    expect(container.querySelector('ul')?.getAttribute('aria-hidden')).toBe('true');
  });
});
