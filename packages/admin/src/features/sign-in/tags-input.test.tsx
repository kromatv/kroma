// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { TagsInput } from '#admin/features/sign-in/tags-input.component';

afterEach(cleanup);

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };

function Groups({ start, changes }: Readonly<{ start: string[]; changes: string[][] }>) {
  const [value, setValue] = useState(start);
  const change = (next: string[]) => {
    changes.push(next);
    setValue(next);
  };
  return <TagsInput label="Groups" value={value} onValueChange={change} placeholder="Add" />;
}

function groups(start: string[] = []) {
  const changes: string[][] = [];
  inputHost.render(
    <KitProvider config={KEYBOARD}>
      <Groups start={start} changes={changes} />
    </KitProvider>,
  );
  const entry = screen.getByPlaceholderText<HTMLInputElement>('Add');
  return { changes, entry };
}

function type(entry: HTMLInputElement, text: string) {
  fireEvent.change(entry, { target: { value: text } });
}

describe('<TagsInput>', () => {
  it('turns each name a separator closes into a tag and keeps the rest typed', () => {
    const { changes, entry } = groups();

    type(entry, 'family,kid');

    expect(changes).toEqual([['family']]);
    expect(entry.value).toBe('kid');
  });

  it('keeps a name already there once', () => {
    const { changes, entry } = groups(['family']);

    type(entry, 'family,');

    expect(changes).toEqual([]);
    expect(entry.value).toBe('');
  });

  it('keeps a name still typed when the entry loses focus', () => {
    const { changes, entry } = groups();
    type(entry, 'kids');

    fireEvent.blur(entry);

    expect(changes).toEqual([['kids']]);
  });

  it('closes the name on Enter and keeps the caret in the entry', () => {
    const { changes, entry } = groups();
    act(() => entry.focus());
    type(entry, 'kids');

    fireEvent.keyDown(entry, { key: 'Enter' });
    fireEvent.blur(entry);

    expect(changes).toEqual([['kids']]);
    expect(document.activeElement).toBe(entry);
  });

  it('takes a tag away when it is pressed and hands the caret back', () => {
    const { changes, entry } = groups(['family', 'kids']);

    inputHost.clearPressGuard();
    fireEvent.click(screen.getByRole('button', { name: 'family' }));

    expect(changes).toEqual([['kids']]);
    expect(document.activeElement).toBe(entry);
  });
});
