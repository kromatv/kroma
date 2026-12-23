// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { SurfaceRadiusProvider, useSurfaceRadius } from './surface-radius';

function Surface() {
  const radius = useSurfaceRadius();
  return <output>{typeof radius === 'number' ? radius : 'moving'}</output>;
}

it('gives the surface the radius of the box it is drawn in, and none on its own', () => {
  const { container } = render(
    <>
      <Surface />
      <SurfaceRadiusProvider radius={24}>
        <Surface />
      </SurfaceRadiusProvider>
    </>,
  );

  expect(container.textContent).toBe('024');
});
