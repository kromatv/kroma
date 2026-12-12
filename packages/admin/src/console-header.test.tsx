// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { Text } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConsoleHeader } from '#admin/console-header.component';

afterEach(() => {
  cleanup();
  windowWidth(0);
});

function header() {
  render(
    <I18nProvider locale="en">
      <ConsoleHeader title="Logs" subtitle="The latest lines" aside={<Text>Live</Text>} />
    </I18nProvider>,
  );
}

function onOneLine(one: HTMLElement, other: HTMLElement): boolean {
  let at = one.parentElement;
  while (at && !at.contains(other)) {
    at = at.parentElement;
  }
  const style = at ? getComputedStyle(at) : null;
  return style?.display === 'flex' && style.flexDirection === 'row';
}

describe('a console header', () => {
  it('pins what goes beside the heading to its line at desk width', () => {
    windowWidth(1200);

    header();

    expect(onOneLine(screen.getByText('Live'), screen.getByText('Logs'))).toBe(true);
  });

  it('lays what goes beside the heading under it on a phone', () => {
    windowWidth(390);

    header();

    expect(onOneLine(screen.getByText('Live'), screen.getByText('Logs'))).toBe(false);
  });
});
