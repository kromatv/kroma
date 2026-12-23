// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { createInputTestHost } from '#ui/testing-input';
import { Dialog } from './dialog.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const texts = () =>
  [...screen.getByRole('dialog').querySelectorAll('*')]
    .filter((node) => node.childElementCount === 0)
    .map((node) => node.textContent)
    .filter(Boolean);

describe('the header a dialog draws itself', () => {
  it('says what the dialog is about where its title is hidden', () => {
    render(
      <Dialog.Root open title="Delete chat?" titleHidden description="It cannot be undone.">
        <Text>Body</Text>
      </Dialog.Root>,
    );

    expect(texts()).toEqual(['It cannot be undone.', 'Body']);
  });

  it('holds the mark alone where nothing is said', () => {
    render(
      <Dialog.Root open title="Delete chat?" titleHidden>
        <Text>Body</Text>
        <Dialog.Media>
          <Text>Bin</Text>
        </Dialog.Media>
      </Dialog.Root>,
    );

    expect(texts()).toEqual(['Bin', 'Body']);
  });

  it('gives way to the one the caller wrote, and names the dialog all the same', () => {
    render(
      <Dialog.Root open title="Delete chat?" description="It cannot be undone.">
        <Dialog.Header>
          <Text>Another title</Text>
        </Dialog.Header>
        <Dialog.Panel>
          <Text>Body</Text>
        </Dialog.Panel>
      </Dialog.Root>,
    );

    expect(texts()).toEqual(['Another title', 'Body']);
    expect(screen.getByRole('dialog', { name: 'Delete chat?' })).toBeTruthy();
  });
});
