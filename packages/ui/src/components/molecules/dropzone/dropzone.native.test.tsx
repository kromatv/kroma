import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Dropzone, type DropzoneRootProps } from './dropzone.component';

const drawn = (props: Readonly<DropzoneRootProps>) =>
  render(
    <Dropzone.Root label="Upload" {...props}>
      <Dropzone.Title>Choose a file</Dropzone.Title>
    </Dropzone.Root>,
  );

describe('the surface where nothing can be dropped', () => {
  it("opens the caller's picker on a press", () => {
    const onBrowse = vi.fn();
    drawn({ onBrowse });

    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(onBrowse).toHaveBeenCalledOnce();
  });

  it.each([{ loading: true }, { disabled: true }])('opens nothing while %o', (held) => {
    const onBrowse = vi.fn();
    drawn({ onBrowse, ...held });

    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(onBrowse).not.toHaveBeenCalled();
  });

  it('spins in place of its words while it is busy', () => {
    drawn({ loading: true });

    expect(screen.queryByText('Choose a file')).toBeNull();
  });
});
