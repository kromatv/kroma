import { declared } from '@kromatv/ui/testing';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { EdgeDock } from './edge-dock.component';

it('holds what it is given still while the page scrolls under it', () => {
  render(
    <EdgeDock>
      <p>A to Z</p>
    </EdgeDock>,
  );

  const dock = screen.getByText('A to Z').parentElement;

  expect(dock && declared(dock, 'position')).toBe('fixed');
});
