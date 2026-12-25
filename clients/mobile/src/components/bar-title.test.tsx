import { windowWidth } from '@kromatv/ui/testing';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NavBesideContext } from '#mobile/lib/layout';
import { scrolled } from '#mobile/lib/reanimated.fixture';
import { BarTitle } from './bar-title.component';

const roomOf = (name: string) =>
  Number.parseInt(screen.getByText(name).parentElement?.style.maxWidth ?? '', 10);

afterEach(() => windowWidth(0));

describe('the name of a page in its bar', () => {
  it('is the heading of a page that shows no other', () => {
    render(<BarTitle>Users</BarTitle>);

    expect(screen.getByRole('heading', { name: 'Users' })).toBeTruthy();
  });

  it('stays out of sight while the page still shows its own', () => {
    render(<BarTitle fade={scrolled(0)}>Dune</BarTitle>);

    expect(screen.getByText('Dune').parentElement?.style.opacity).toBe('0');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('leaves its room to each control at the end of the bar', () => {
    windowWidth(402);

    render(
      <>
        <BarTitle>Alone</BarTitle>
        <BarTitle buttons={2}>With two</BarTitle>
      </>,
    );

    expect(roomOf('Alone')).toBe(310);
    expect(roomOf('With two')).toBe(210);
  });

  it('counts the menu standing beside the page out of its room', () => {
    windowWidth(1194);

    render(
      <NavBesideContext value={320}>
        <BarTitle>Beside a menu</BarTitle>
      </NavBesideContext>,
    );

    expect(roomOf('Beside a menu')).toBe(782);
  });
});
