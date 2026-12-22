// @vitest-environment jsdom

import { declared } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { EdgeDock } from './edge-dock.component';

afterEach(cleanup);

it('holds what it is given still while the page scrolls under it', () => {
  render(
    <EdgeDock>
      <p>A to Z</p>
    </EdgeDock>,
  );

  const dock = screen.getByText('A to Z').parentElement;

  expect(dock && declared(dock, 'position')).toBe('fixed');
});
