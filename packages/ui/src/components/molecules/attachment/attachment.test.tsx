// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { Message } from '#ui/components/molecules/message';
import { declared, onScreen, wearsRing } from '#ui/testing';
import { Attachment, type AttachmentRootProps } from './attachment.component';

afterEach(cleanup);

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function Summary({
  onPreview,
  onCopy,
  ...root
}: Readonly<
  Omit<AttachmentRootProps, 'children'> & { onPreview?: () => void; onCopy?: () => void }
>) {
  return (
    <Attachment.Root {...root}>
      <Attachment.Media name="file-search" />
      <Attachment.Title>research-summary.pdf</Attachment.Title>
      <Attachment.Subtitle>Open preview dialog</Attachment.Subtitle>
      <Attachment.Actions>
        <Focusable label="Copy link" onPress={onCopy} />
      </Attachment.Actions>
      <Attachment.Trigger label="Preview research-summary.pdf" onPress={onPreview} />
    </Attachment.Root>
  );
}

function nearest(text: string, property: string): string | null {
  for (let at: HTMLElement | null = screen.getByText(text); at; at = at.parentElement) {
    const value = declared(at, property);
    if (value) {
      return value;
    }
  }
  return null;
}

describe('an attachment', () => {
  it('names itself by its title and the line under it', () => {
    render(onScreen(<Summary />));

    expect(screen.getByText('research-summary.pdf')).toBeDefined();
    expect(screen.getByText('Open preview dialog')).toBeDefined();
  });

  it('is announced busy while it uploads', () => {
    render(onScreen(<Summary state="uploading" />));

    expect(screen.getByText('research-summary.pdf').closest('[aria-busy="true"]')).not.toBeNull();
  });

  it('is not busy once it is in', () => {
    render(onScreen(<Summary />));

    expect(screen.getByText('research-summary.pdf').closest('[aria-busy="true"]')).toBeNull();
  });

  it('turns its name to the danger colour when the upload failed', () => {
    render(onScreen(<Summary state="error" />));

    expect(declared(screen.getByText('research-summary.pdf'), 'color')).toContain('danger');
  });

  it('lines itself up with the message it is written in', () => {
    render(
      onScreen(
        <Message.Root align="end">
          <Summary />
        </Message.Root>,
      ),
    );

    expect(nearest('research-summary.pdf', 'alignSelf')).toBe('flex-end');
  });
});

describe('the trigger', () => {
  it('makes the picture and the name one button, run on a press', () => {
    const onPreview = vi.fn();
    render(onScreen(<Summary onPreview={onPreview} />));

    fireEvent.click(screen.getByRole('button', { name: 'Preview research-summary.pdf' }));

    expect(onPreview).toHaveBeenCalledTimes(1);
  });

  it('leaves the actions focus stops of their own', () => {
    const onCopy = vi.fn();
    render(onScreen(<Summary onCopy={onCopy} />, { remote: true }));
    press('ArrowRight');

    press('ArrowRight');
    press('Enter');

    expect(wearsRing(screen.getByRole('button', { name: 'Copy link' }))).toBe(true);
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it('opens on OK under a remote', () => {
    const onPreview = vi.fn();
    render(onScreen(<Summary onPreview={onPreview} />, { remote: true }));
    press('ArrowRight');

    press('Enter');

    expect(onPreview).toHaveBeenCalledTimes(1);
  });

  it('is no button where the attachment has none', () => {
    render(
      onScreen(
        <Attachment.Root>
          <Attachment.Media name="file-text" />
          <Attachment.Title>sales-dashboard.pdf</Attachment.Title>
        </Attachment.Root>,
      ),
    );

    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('a group', () => {
  it('is a region the arrows scroll when it is named', () => {
    render(
      onScreen(
        <Attachment.Group label="Attachments">
          <Attachment.Root orientation="vertical">
            <Attachment.Media src="https://picsum.photos/seed/a/300/200" alt="Workspace" />
            <Attachment.Title>workspace.png</Attachment.Title>
          </Attachment.Root>
        </Attachment.Group>,
      ),
    );

    expect(screen.getByRole('region', { name: 'Attachments' })).toBeDefined();
  });

  it('gives a horizontal attachment a fixed width', () => {
    render(
      onScreen(
        <Attachment.Group>
          <Attachment.Root>
            <Attachment.Title>customers.csv</Attachment.Title>
          </Attachment.Root>
        </Attachment.Group>,
      ),
    );

    expect(nearest('customers.csv', 'width')).toBe('256px');
  });
});

describe('a part outside its Root', () => {
  it('says so rather than rendering nothing', () => {
    expect(() => render(<Attachment.Title>orphan.pdf</Attachment.Title>)).toThrow(
      '<Attachment.Title> must be used inside <Attachment.Root>',
    );
  });
});
