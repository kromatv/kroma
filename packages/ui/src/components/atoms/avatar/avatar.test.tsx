import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { onScreen } from '#ui/testing';
import { Avatar } from './avatar.component';

const corner = (container: HTMLElement) => container.firstElementChild?.lastElementChild ?? null;

const shown = () =>
  [...document.querySelectorAll('img')].map((picture) => picture.getAttribute('src'));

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

describe('what an Avatar says without a photo', () => {
  it('is the whole name, not the initials it draws', () => {
    render(<Avatar name="Pranathi P" />);

    expect(screen.getByRole('img', { name: 'Pranathi P' }).textContent).toBe('PP');
  });

  it('is nothing for a face with no name', () => {
    render(<Avatar />);

    expect(screen.queryByRole('img')).toBeNull();
  });

  it('is the name of the photo alone while it loads', () => {
    render(<Avatar name="Pranathi P" src="/wave.webp" />);

    expect(screen.getAllByRole('img', { name: 'Pranathi P' })).toHaveLength(1);
  });
});

describe('the picture of an Avatar', () => {
  const FACE = <Avatar name="Pranathi P" src="/wave.webp" motion="/wave.avif" />;

  it('holds still on its own, and moves when it is told to', () => {
    const { rerender } = render(FACE);
    expect(shown()).toEqual(['/wave.webp']);

    rerender(<Avatar name="Pranathi P" src="/wave.webp" motion="/wave.avif" playing />);

    expect(shown()).toEqual(['/wave.webp', '/wave.avif']);
  });

  it('moves under the focus of the control it is in', () => {
    render(
      onScreen(
        <Focusable label="Pranathi P" autoFocus>
          {FACE}
        </Focusable>,
      ),
    );

    expect(shown()).toEqual(['/wave.webp', '/wave.avif']);
  });

  it('moves under the pointer, and stops once it leaves', () => {
    render(<Focusable label="Pranathi P">{FACE}</Focusable>);
    const control = screen.getByRole('button', { name: 'Pranathi P' });

    fireEvent.pointerEnter(control);
    expect(shown()).toEqual(['/wave.webp', '/wave.avif']);

    fireEvent.pointerLeave(control);
    expect(shown()).toEqual(['/wave.webp']);
  });
});
