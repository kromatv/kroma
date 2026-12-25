// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { activeTheme } from '#ui/core';
import { press } from '#ui/input-host.fixture';

import { FocusRegion, FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared, wearsRing } from '#ui/testing';
import { NumberField } from './number-field.component';

describe('NumberField', () => {
  it('rings a focused stepper on its own edge, where the well leaves no room', () => {
    render(
      <FocusScope>
        <FocusRegion>
          <NumberField label="Débit" value={3} onValueChange={() => {}} />
        </FocusRegion>
      </FocusScope>,
    );

    press('ArrowDown');

    const edge = activeTheme().ring.focusInside;
    const step = screen.getByLabelText('Increase');
    expect(declared(step, 'outlineOffset')).toBe(`${edge.outlineOffset}px`);
    expect(declared(step, 'outlineWidth')).toBe(`${edge.outlineWidth}px`);
  });

  it('leaves an unfocused stepper no outline to suppress', () => {
    render(
      <FocusScope>
        <FocusRegion>
          <NumberField label="Débit" value={3} onValueChange={() => {}} />
        </FocusRegion>
      </FocusScope>,
    );

    expect(wearsRing(screen.getByLabelText('Increase'))).toBe(false);
  });
});
