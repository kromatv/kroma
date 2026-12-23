// @vitest-environment jsdom

import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DESK, press, show, shown, shut } from './workbench.fixture';

afterEach(shut);

function key(name: string, held: { ctrlKey?: boolean } = {}): void {
  fireEvent.keyDown(document, { key: name, ...held });
}

const palette = () => screen.queryByLabelText('Search the component list');

function searchFor(words: string): void {
  key('k', { ctrlKey: true });
  fireEvent.change(screen.getByLabelText('Search the component list'), {
    target: { value: words },
  });
}

describe('what a workbench opens on', () => {
  it('opens the first article at an address naming nothing', () => {
    show({});

    expect(screen.getByText('Add it to your app.')).toBeTruthy();
    expect(screen.queryByText('Press me in neutral')).toBeNull();
  });

  it('opens the first component where there is no article', () => {
    show({}, { pages: undefined });

    expect(screen.getByText('Press me in neutral')).toBeTruthy();
  });

  it('opens the component the address names', () => {
    show({ story: 'card' });

    expect(screen.getByText('A card')).toBeTruthy();
    expect(screen.queryByText('Add it to your app.')).toBeNull();
  });

  it('opens the article the address names', () => {
    show({ page: 'tokens' });

    expect(screen.getByText('A token is a name.')).toBeTruthy();
  });

  it('opens the first component for a story or an article that is gone', () => {
    show({ story: 'moved' });
    expect(screen.getByText('Press me in neutral')).toBeTruthy();
    cleanup();

    show({ page: 'moved' });
    expect(screen.getByText('Press me in neutral')).toBeTruthy();
  });

  it('opens the view the address names', () => {
    show({ story: 'card', view: 'docs' });

    expect(screen.getByText('How to use a card.')).toBeTruthy();
  });

  it('draws nothing with no component to show', () => {
    show({}, { stories: [] });

    expect(shown('Search components')).toBe(false);
    expect(screen.queryByText('Add it to your app.')).toBeNull();
  });

  it('keeps the address in the browser when no router is given', () => {
    show({}, { router: undefined });
    press('Expand Actions');
    press('Button');

    expect(location.pathname).toBe('/story/button');
    history.replaceState(null, '', '/');
  });
});

describe('the search', () => {
  it('opens on the command key and from the list', () => {
    windowWidth(DESK);
    show({ story: 'button' });
    expect(palette()).toBeNull();

    key('k', { ctrlKey: true });
    expect(palette()).toBeTruthy();
    key('Escape');
    expect(palette()).toBeNull();

    press('Search components');
    expect(palette()).toBeTruthy();
  });

  it('opens the component it found, and closes', () => {
    show({ page: 'tokens' });

    searchFor('card');
    key('Enter');

    expect(palette()).toBeNull();
    expect(screen.getByText('A card')).toBeTruthy();
  });

  it('opens the article it found, and closes', () => {
    show({ story: 'button' });

    searchFor('reading');
    key('Enter');

    expect(palette()).toBeNull();
    expect(screen.getByText('A token is a name.')).toBeTruthy();
  });
});

describe('the controls', () => {
  it('redraws the component with what was changed', () => {
    windowWidth(DESK);
    show({ story: 'button' });

    press('danger');

    expect(screen.getByText('Press me in danger')).toBeTruthy();
  });

  it('keeps what was changed on a component while another is open', () => {
    windowWidth(DESK);
    show({ story: 'button' });
    press('danger');

    press('Expand Layout');
    press('Card');
    expect(screen.getByText('A card')).toBeTruthy();
    press('Button');

    expect(screen.getByText('Press me in danger')).toBeTruthy();
  });

  it('puts the component back as it was declared', () => {
    windowWidth(DESK);
    show({ story: 'button' });
    press('danger');

    press('Reset');

    expect(screen.getByText('Press me in neutral')).toBeTruthy();
  });

  it('opens a component on its preview, whatever view the last one was on', () => {
    windowWidth(DESK);
    show({ story: 'card', view: 'docs' });

    press('Expand Actions');
    press('Button');

    expect(screen.getByText('Press me in neutral')).toBeTruthy();
  });
});

describe('a screenshot', () => {
  it('draws the component alone', () => {
    show({ story: 'button', shot: true });

    expect(screen.getByText('Press me in neutral')).toBeTruthy();
    expect(shown('Search components')).toBe(false);
  });

  it('lists the components when none is named', () => {
    show({ shot: true });

    expect(screen.getByText('KROMA_STORY_IDS:button,card')).toBeTruthy();
  });
});
