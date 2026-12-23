// @vitest-environment jsdom
import { cleanup, render as renderRaw, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { onScreen } from '#ui/testing';
import { Button, type ButtonProps } from './button.component';

afterEach(cleanup);

const look = (props: Readonly<ButtonProps>) => {
  renderRaw(onScreen(<Button {...props} label="Save" />));
  const { alignSelf, backgroundColor } = getComputedStyle(screen.getByLabelText('Save'));
  cleanup();
  return { alignSelf, backgroundColor };
};

describe('the look of a button', () => {
  it('is as wide as its words, unless it is asked to fill the row', () => {
    expect(look({}).alignSelf).not.toBe('stretch');
    expect(look({ block: true }).alignSelf).toBe('stretch');
  });

  it('is lit only while it is active', () => {
    const idle = look({ variant: 'outline' });

    expect(look({ variant: 'outline', active: false })).toEqual(idle);
    expect(look({ variant: 'outline', active: true })).not.toEqual(idle);
  });
});
