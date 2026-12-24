// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { Text } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';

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

  it('keeps it there on a phone, with the subtitle under both', () => {
    windowWidth(390);

    header();

    expect(onOneLine(screen.getByText('Live'), screen.getByText('Logs'))).toBe(true);
    expect(onOneLine(screen.getByText('Live'), screen.getByText('The latest lines'))).toBe(false);
  });
});

describe('a console header with an overline', () => {
  it('names what the page belongs to over the title, on a line of its own', () => {
    windowWidth(390);

    render(
      <I18nProvider locale="en">
        <ConsoleHeader overline="KROMA" title="Dashboard" />
      </I18nProvider>,
    );

    expect(onOneLine(screen.getByText('KROMA'), screen.getByText('Dashboard'))).toBe(false);
    expect(screen.getByRole('heading').textContent).toBe('Dashboard');
  });

  it('lays nothing under the heading when nothing goes beside it', () => {
    windowWidth(390);

    const { container } = render(
      <I18nProvider locale="en">
        <ConsoleHeader title="Storage" />
      </I18nProvider>,
    );

    expect(container.textContent).toBe('Storage');
  });
});

function counted() {
  render(
    <I18nProvider locale="en">
      <ConsoleHeader title="Playback history" suffix="12 plays" subtitle="Every play here." />
    </I18nProvider>,
  );
}

describe('a console header with a count', () => {
  it('keeps the count beside the title at desk width', () => {
    windowWidth(1200);

    counted();

    expect(screen.getByRole('heading').textContent).toBe('Playback history 12 plays');
    expect(screen.getByText('Every play here.')).toBeTruthy();
  });

  it('moves the count under the title on a phone, ahead of the subtitle', () => {
    windowWidth(390);

    counted();

    expect(screen.getByRole('heading').textContent).toBe('Playback history');
    expect(screen.getByText('12 plays · Every play here.')).toBeTruthy();
  });

  it('lays the count alone under the title when there is no subtitle', () => {
    windowWidth(390);

    render(
      <I18nProvider locale="en">
        <ConsoleHeader title="KROMA" suffix=" Dashboard" />
      </I18nProvider>,
    );

    expect(screen.getByRole('heading').textContent).toBe('KROMA');
    expect(screen.getByText('Dashboard')).toBeTruthy();
  });
});
