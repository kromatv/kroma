// @vitest-environment jsdom
import { cleanup, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ButtonGroup } from '#ui/components/molecules/button-group';
import { CONTROL, controlRadius } from '#ui/lib/field/field-shell';
import { onScreen } from '#ui/testing';
import { Button } from './button.component';

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

afterEach(cleanup);

const corner = (label: string) =>
  getComputedStyle(screen.getByLabelText(label)).borderTopLeftRadius;

describe('the corner of a Button', () => {
  it('is the shell corner when no radius is asked for', () => {
    render(<Button label="Get Started" onPress={() => {}} />);

    expect(corner('Get Started')).toBe(String(controlRadius(CONTROL.md)));
  });

  it('takes a radius token, which is how a button is made a pill', () => {
    render(<Button label="Get Started" radius="pill" onPress={() => {}} />);

    expect(corner('Get Started')).toBe('var(--radius-pill)');
  });

  it('takes a radius in px', () => {
    render(<Button label="Get Started" radius={4} onPress={() => {}} />);

    expect(corner('Get Started')).toBe('4px');
  });

  it('leaves a member of a group to the shape the group hands it', () => {
    render(
      <ButtonGroup.Root label="Actions">
        <Button label="Archive" radius="pill" />
        <Button label="Report" radius="pill" />
      </ButtonGroup.Root>,
    );

    expect(getComputedStyle(screen.getByLabelText('Report')).borderTopLeftRadius).toBe('0px');
  });
});
