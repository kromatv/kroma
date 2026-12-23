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
    expect(screen.getByRole('tab', { selected: false }).tabIndex).toBe(-1);
  });

  it('keeps its place on any other key', () => {
    render(<Files />);

    fireEvent.keyDown(chosen(), { key: 'a' });

    expect(chosen().textContent).toBe('lib.rs');
  });
});
