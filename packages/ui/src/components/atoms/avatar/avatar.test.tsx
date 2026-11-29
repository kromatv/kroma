// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Avatar } from './avatar.component';

afterEach(cleanup);

const corner = (container: HTMLElement) => container.firstElementChild?.lastElementChild ?? null;

describe('the corner of an Avatar', () => {
  it('draws the badge glyph it is given', () => {
    const { container } = render(<Avatar name="Pranathi P" badge="plus" />);

    expect(container.querySelector('.tabler-icon-plus')).toBeTruthy();
  });

  it('draws the padlock of a locked profile in place of any other badge', () => {
    const { container } = render(<Avatar name="Pranathi P" badge="plus" locked />);

    expect(container.querySelector('.tabler-icon-lock')).toBeTruthy();
    expect(container.querySelector('.tabler-icon-plus')).toBeNull();
  });

  it('draws a status dot in the colour it is given', () => {
    const { container } = render(<Avatar name="Evil Rabbit" dot="#16a34a" />);

    expect(getComputedStyle(corner(container) ?? document.body).backgroundColor).toBe(
      'rgb(22, 163, 74)',
    );
  });

  it('gives the corner to a badge over a dot', () => {
    const { container } = render(<Avatar name="Evil Rabbit" dot="#16a34a" badge="plus" />);

    expect(getComputedStyle(corner(container) ?? document.body).backgroundColor).not.toBe(
      'rgb(22, 163, 74)',
    );
  });
});
