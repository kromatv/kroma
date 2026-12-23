// @vitest-environment jsdom
import { cleanup, fireEvent, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { ButtonGroup } from '#ui/components/molecules/button-group';
import { onScreen } from '#ui/testing';
import { Button } from './button.component';

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

afterEach(cleanup);

const button = () => screen.getByLabelText('Save');
const padding = () => getComputedStyle(button()).paddingTop;
const glyphs = () => button().querySelectorAll('svg').length;

describe('a button that is working', () => {
  it('takes no press', () => {
    const onPress = vi.fn();
    render(<Button label="Save" loading onPress={onPress} />);

    fireEvent.click(button());

    expect(onPress).not.toHaveBeenCalled();
  });

  it('spins where its leading glyph was, and keeps the other one', () => {
    render(<Button label="Save" icon="check" iconRight="chevron-right" />);
    const idle = glyphs();
    cleanup();

    render(<Button label="Save" icon="check" iconRight="chevron-right" loading />);

    expect(idle).toBe(2);
    expect(glyphs()).toBe(1);
    expect(button().firstElementChild?.tagName).not.toBe('svg');
  });
});

describe('what a button says', () => {
  it('is its label, with no glyph of its own', () => {
    render(<Button label="Save" />);

    expect(button().textContent).toBe('Save');
    expect(glyphs()).toBe(0);
  });

  it('is what it is given when it has no label', () => {
    render(
      <Button>
        <Text>Save all</Text>
      </Button>,
    );

    expect(screen.getByRole('button').textContent).toBe('Save all');
  });
});

describe('the size of a button', () => {
  it('is the one of its group, unless it asks for its own', () => {
    render(
      <ButtonGroup.Root label="Actions" size="tv">
        <Button label="Save" />
      </ButtonGroup.Root>,
    );
    const grouped = padding();
    cleanup();
    render(<Button label="Save" size="tv" />);
    const alone = padding();
    cleanup();

    render(
      <ButtonGroup.Root label="Actions" size="tv">
        <Button label="Save" size="sm" />
      </ButtonGroup.Root>,
    );

    expect(grouped).toBe(alone);
    expect(padding()).not.toBe(grouped);
  });
});
