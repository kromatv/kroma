// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickImage } from '#web/shared/lib/pick-image';

const PHOTO = new File(['png'], 'poster.png', { type: 'image/png' });

function chooser(answer: (input: HTMLInputElement) => void) {
  const input = document.createElement('input');
  vi.spyOn(document, 'createElement').mockReturnValue(input);
  vi.spyOn(input, 'click').mockImplementation(() => answer(input));
  return input;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('an image from the file chooser', () => {
  it('is the file chosen, from a chooser that offers images only', async () => {
    const input = chooser((opened) => {
      Object.defineProperty(opened, 'files', { value: [PHOTO] });
      opened.dispatchEvent(new Event('change'));
    });

    await expect(pickImage()).resolves.toBe(PHOTO);
    expect(input.accept).toBe('image/*');
  });

  it('is nothing when the chooser is closed', async () => {
    chooser((opened) => opened.dispatchEvent(new Event('cancel')));

    await expect(pickImage()).resolves.toBeNull();
  });

  it('is nothing when the chooser comes back empty', async () => {
    chooser((opened) => opened.dispatchEvent(new Event('change')));

    await expect(pickImage()).resolves.toBeNull();
  });
});
