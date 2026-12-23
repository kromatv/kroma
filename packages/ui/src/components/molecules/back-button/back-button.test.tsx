// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInputTestHost, declared, onScreen } from '#ui/testing';
import { BackButton, type BackButtonProps } from './back-button.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const show = (props: BackButtonProps = {}) => render(onScreen(<BackButton {...props} />));

const button = () => screen.getByRole('button');
const chevron = () => button().querySelector('.tabler-icon-chevron-left');

const fill = (name: string) => declared(screen.getByRole('button', { name }), 'background-color');

describe('BackButton', () => {
  it('is a disc with a chevron, named in plain English', () => {
    show();

    expect(button().getAttribute('aria-label')).toBe('Back');
    expect(button().textContent).toBe('');
    expect(chevron()).toBeTruthy();
  });

  it('draws the chevron at half the diameter of the disc', () => {
    show({ diameter: 60 });

    expect(chevron()?.getAttribute('width')).toBe('30');
    expect(declared(button(), 'width')).toBe('60px');
  });

  it('is 44 px wide, unless a caller states the size of the disc and of the chevron', () => {
    show();
    show({ diameter: 60, glyph: 20, label: 'Close' });

    expect(declared(screen.getByLabelText('Back'), 'width')).toBe('44px');
    expect(screen.getByLabelText('Close').querySelector('svg')?.getAttribute('width')).toBe('20');
  });

  it('spells out where it goes beside the chevron', () => {
    show({ text: 'Modules', label: 'Back' });

    expect(screen.getByRole('button', { name: 'Modules' }).textContent).toBe('Modules');
    expect(chevron()).toBeTruthy();
  });

  it('goes back when pressed, as a disc and with words', () => {
    const onPress = vi.fn();
    show({ onPress, label: 'Disc' });
    show({ onPress, text: 'Modules' });

    fireEvent.click(screen.getByLabelText('Disc'));
    fireEvent.click(screen.getByRole('button', { name: 'Modules' }));

    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('keeps a loud variant with words, and is quiet in any other', () => {
    show({ text: 'Delete', variant: 'danger' });
    show({ text: 'Save', variant: 'primary' });
    show({ text: 'Modules', variant: 'glass' });
    show({ text: 'Quiet', variant: 'ghost' });

    expect(fill('Modules')).toBe(fill('Quiet'));
    expect(new Set([fill('Delete'), fill('Save'), fill('Quiet')]).size).toBe(3);
  });
});
