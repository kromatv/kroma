// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { Toaster } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Chip,
  ConsoleSearch,
  flash,
  useThrottledReload,
} from '#admin/shared/console/table-console';

const show = (ui: ReactElement) => render(<I18nProvider locale="fr">{ui}</I18nProvider>);

afterEach(() => {
  cleanup();
  windowWidth(0);
});

describe('a console notice', () => {
  it('is drawn by the shell toaster, which reads it out', async () => {
    show(<Toaster />);

    act(() => flash('3 titres relancés'));

    expect(await screen.findByText('3 titres relancés')).toBeTruthy();
  });
});

describe('the console search', () => {
  it('names the button that empties it, which draws a glyph and no words', () => {
    show(<ConsoleSearch value="severance" onChange={vi.fn()} placeholder="Chercher un titre" />);

    expect(screen.getByRole('button', { name: 'Effacer' })).toBeTruthy();
  });

  it('empties itself from that button', () => {
    const onChange = vi.fn();
    show(<ConsoleSearch value="severance" onChange={onChange} placeholder="Chercher un titre" />);

    fireEvent.click(screen.getByRole('button', { name: 'Effacer' }));

    expect(onChange).toHaveBeenCalledWith('');
  });
});

function widthOf(box: Element | null): string {
  return box ? getComputedStyle(box).width : '';
}

describe('the console search on a phone', () => {
  it('runs the width of its line', () => {
    windowWidth(390);

    const { container } = show(
      <ConsoleSearch value="" onChange={vi.fn()} placeholder="Chercher" />,
    );

    expect(widthOf(container.firstElementChild)).toBe('100%');
  });

  it('keeps its own width at desk width', () => {
    windowWidth(1200);

    const { container } = show(
      <ConsoleSearch value="" onChange={vi.fn()} placeholder="Chercher" />,
    );

    expect(widthOf(container.firstElementChild)).toBe('320px');
  });
});

describe('a console filter chip', () => {
  it('picks its filter when pressed', () => {
    const onClick = vi.fn();
    show(<Chip label="Vidéo" count={2} tone="blue" on onClick={onClick} />);

    fireEvent.click(screen.getByRole('button', { name: /Vidéo/ }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('a reload driven by server events', () => {
  it('runs once for a burst, and again once the window has passed', () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    const { result } = renderHook(() => useThrottledReload(reload));

    result.current();
    result.current();
    vi.advanceTimersByTime(1500);
    result.current();

    expect(reload).toHaveBeenCalledTimes(2);
  });
});
