// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { TabList } from './tab-list.component';

function Files() {
  const [file, setFile] = useState('lib.rs');
  return (
    <TabList
      label="Files"
      choices={[
        { id: 'lib.rs', label: 'lib.rs' },
        { id: 'row.rs', label: 'row.rs' },
        { id: 'kept.rs', label: 'kept.rs' },
      ]}
      value={file}
      onChange={setFile}
      controls="code"
    />
  );
}

const chosen = () => screen.getByRole('tab', { selected: true });

afterEach(cleanup);

describe('TabList', () => {
  it('moves the choice and the focus with the arrow keys', () => {
    render(<Files />);

    fireEvent.keyDown(chosen(), { key: 'ArrowRight' });

    expect(chosen().textContent).toBe('row.rs');
    expect(document.activeElement).toBe(chosen());
    expect(chosen().tabIndex).toBe(0);
    expect(screen.getAllByRole('tab', { selected: false }).map((tab) => tab.tabIndex)).toEqual([
      -1, -1,
    ]);
    expect(screen.getByRole('tablist').tabIndex).toBe(-1);
  });

  it('follows the arrows the other way where the text is written from the right', () => {
    render(
      <div style={{ direction: 'rtl' }}>
        <Files />
      </div>,
    );

    fireEvent.keyDown(chosen(), { key: 'ArrowLeft' });

    expect(chosen().textContent).toBe('row.rs');
  });

  it('keeps its place on any other key', () => {
    render(<Files />);

    fireEvent.keyDown(chosen(), { key: 'a' });

    expect(chosen().textContent).toBe('lib.rs');
  });
});
