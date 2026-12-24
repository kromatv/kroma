// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Source } from '#site/lib/developers/scenes';
import { SourceWindow } from './source-window.component';

const file = (path: Source['path'], code: string, marks: string[] = []): Source => ({
  path,
  code,
  marks,
  lines: code.split('\n').map((text) => [{ text, kind: 'plain' }]),
});

const LIB = file('server/src/lib.rs', 'fn keep()\nfn pick()', ['keep']);
const ROW = file('server/src/row.rs', 'fn row()');

const lines = (container: HTMLElement) => [...container.querySelectorAll('pre code > span')];
const lit = (container: HTMLElement) =>
  [...container.querySelectorAll('.code-ran')].map(({ textContent }) => textContent?.trim());

afterEach(cleanup);

describe('SourceWindow', () => {
  it('shows a single file as the one open tab', () => {
    render(<SourceWindow sources={[LIB]} />);

    const tab = screen.getByRole('tab', { name: 'server/src/lib.rs', selected: true });
    const panel = screen.getByRole('tabpanel', { name: 'server/src/lib.rs' });
    expect(tab.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.tabIndex).toBe(0);
  });

  it('opens the first of several files, then the one that is chosen', () => {
    const { container } = render(<SourceWindow sources={[LIB, ROW]} />);
    expect(container.querySelector('pre')?.textContent).toContain('fn keep()');

    fireEvent.click(screen.getByRole('tab', { name: 'server/src/row.rs' }));

    expect(container.querySelector('pre')?.textContent).toContain('fn row()');
  });

  it('stays on a file that is there when there are fewer of them', () => {
    const { container, rerender } = render(<SourceWindow sources={[LIB, ROW]} />);
    fireEvent.click(screen.getByRole('tab', { name: 'server/src/row.rs' }));

    rerender(<SourceWindow sources={[LIB]} />);

    expect(container.querySelector('pre')?.textContent).toContain('fn keep()');
  });

  it('is not drawn without a file', () => {
    const { container } = render(<SourceWindow sources={[]} />);

    expect(container.innerHTML).toBe('');
  });

  it('lights the marked lines once they ran, and again each time', () => {
    const { container, rerender } = render(<SourceWindow sources={[LIB]} />);
    expect(lit(container)).toEqual([]);

    rerender(<SourceWindow sources={[LIB]} ran={1} />);
    const [marked, other] = lines(container);
    expect(lit(container)).toEqual(['fn keep()']);

    rerender(<SourceWindow sources={[LIB]} ran={2} />);
    expect(lines(container)[0]).not.toBe(marked);
    expect(lines(container)[1]).toBe(other);
  });
});
