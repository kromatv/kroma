// @vitest-environment jsdom

import { Text } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DESK, press, show, shown, shut } from '../workbench.fixture';

const LAPTOP = 1000;
const PHONE = 390;

afterEach(shut);

function grow(width: number): void {
  act(() => windowWidth(width));
}

const seam = (name: string) => screen.queryByLabelText(name) !== null;

describe('the regions of a wide window', () => {
  it('sets the list, the canvas and the inspector side by side', () => {
    windowWidth(DESK);
    show({ story: 'button' });

    expect(shown('Collapse Actions')).toBe(true);
    expect(seam('Resize the component list')).toBe(true);
    expect(seam('Resize the inspector')).toBe(true);
    expect(shown('Controls')).toBe(true);
    expect(shown('Browse components')).toBe(false);
  });

  it('gives an article the inspector’s width', () => {
    windowWidth(DESK);
    show({ page: 'tokens' });

    expect(seam('Resize the component list')).toBe(true);
    expect(seam('Resize the inspector')).toBe(false);
    expect(shown('Controls')).toBe(false);
  });

  it('gives a component’s document the inspector’s width', () => {
    windowWidth(DESK);
    show({ story: 'card' });
    expect(shown('Controls')).toBe(true);

    press('Docs');

    expect(screen.getByText('How to use a card.')).toBeTruthy();
    expect(shown('Controls')).toBe(false);
    expect(seam('Resize the inspector')).toBe(false);
  });

  it('gives the canvas the whole window, and gives it back', () => {
    windowWidth(DESK);
    show({ story: 'button' });

    press('Give the canvas the whole window');
    expect(shown('Collapse Actions')).toBe(false);
    expect(shown('Controls')).toBe(false);
    expect(screen.getByText('Press me in neutral')).toBeTruthy();

    press('Show the tree and inspector');
    expect(shown('Collapse Actions')).toBe(true);
    expect(shown('Controls')).toBe(true);
  });

  it('names the host in the list, above and below the components', () => {
    windowWidth(DESK);
    show(
      { story: 'button' },
      { title: 'Atelier', brand: <Text>Mark</Text>, footer: <Text>v1.2</Text> },
    );

    expect(screen.getByText('Atelier')).toBeTruthy();
    expect(screen.getByText('Mark')).toBeTruthy();
    expect(screen.getByText('v1.2')).toBeTruthy();
  });

  it('adds the host’s own lens to the toolbar', () => {
    windowWidth(DESK);
    const locale = {
      id: 'locale',
      name: 'Language',
      choices: [{ value: 'en', label: 'English' }],
      value: 'en',
      onChange: () => undefined,
    };
    show({ story: 'button' }, { lenses: [locale] });

    expect(shown('Language: English')).toBe(true);
  });
});

describe('the regions of a laptop', () => {
  it('keeps the list beside the canvas and docks the inspector under it', () => {
    windowWidth(LAPTOP);
    show({ story: 'button' });

    expect(shown('Collapse Actions')).toBe(true);
    expect(seam('Resize the inspector')).toBe(true);
    expect(shown('Controls')).toBe(true);
    expect(shown('Show the inspector')).toBe(false);
    expect(shown('Hide the inspector')).toBe(false);
  });
});

describe('the regions of a phone', () => {
  it('puts the list behind a button, and docks an inspector that shuts', () => {
    windowWidth(PHONE);
    show({ story: 'button' });

    expect(shown('Collapse Actions')).toBe(false);
    expect(shown('Browse components')).toBe(true);
    expect(seam('Resize the component list')).toBe(false);
    expect(seam('Resize the inspector')).toBe(true);
    expect(shown('Hide the inspector')).toBe(true);
  });

  it('opens the list from a component, and shuts it once one is chosen', () => {
    windowWidth(PHONE);
    show({ story: 'button' });

    press('Browse components');
    press('Expand Layout');
    press('Card');

    expect(screen.getByText('A card')).toBeTruthy();
    expect(shown('Collapse Layout')).toBe(false);
  });

  it('opens the list from an article, which carries no toolbar', () => {
    windowWidth(PHONE);
    show({ page: 'tokens' });

    press('Browse components');
    press('Installing the kit');

    expect(screen.getByText('Add it to your app.')).toBeTruthy();
    expect(shown('Collapse Guides')).toBe(false);
  });

  it('shuts the list from its own button and from the canvas beside it', () => {
    windowWidth(PHONE);
    show({ story: 'button' });

    for (const at of [0, 1]) {
      press('Browse components');
      expect(shown('Collapse Actions')).toBe(true);
      const closer = screen.getAllByRole('button', { name: 'Close component list' })[at];
      fireEvent.click(closer ?? document.body);
      expect(shown('Collapse Actions')).toBe(false);
    }
  });

  it('does not reopen the list when a window that grew comes back', () => {
    windowWidth(PHONE);
    show({ story: 'button' });
    press('Browse components');

    grow(DESK);
    expect(shown('Collapse Actions')).toBe(true);
    grow(PHONE);

    expect(shown('Collapse Actions')).toBe(false);
    expect(shown('Browse components')).toBe(true);
  });

  it('hides the list’s button while the canvas has the whole window', () => {
    windowWidth(PHONE);
    show({ story: 'button' });

    press('Give the canvas the whole window');

    expect(shown('Browse components')).toBe(false);
    expect(seam('Resize the inspector')).toBe(false);
  });
});
