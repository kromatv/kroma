// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onScreen, wearsRing } from '#ui/testing';
import { Breadcrumb, type BreadcrumbRootProps } from './breadcrumb.component';

afterEach(cleanup);

function Trail({
  onHome,
  ...props
}: Readonly<Omit<BreadcrumbRootProps, 'children'> & { onHome?: () => void }>) {
  return (
    <Breadcrumb.Root {...props}>
      <Breadcrumb.Item>
        <Breadcrumb.Link onPress={onHome}>Home</Breadcrumb.Link>
      </Breadcrumb.Item>
      <Breadcrumb.Separator />
      <Breadcrumb.Item>
        <Breadcrumb.Link onPress={() => {}}>Components</Breadcrumb.Link>
      </Breadcrumb.Item>
      <Breadcrumb.Separator icon="point-filled" />
      <Breadcrumb.Item>
        <Breadcrumb.Page>Breadcrumb</Breadcrumb.Page>
      </Breadcrumb.Item>
    </Breadcrumb.Root>
  );
}

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('<Breadcrumb>', () => {
  it('is a navigation landmark named in the reader language', () => {
    render(onScreen(<Trail />));

    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeDefined();
  });

  it('takes the name it is given', () => {
    render(onScreen(<Trail label="Library path" />));

    expect(screen.getByRole('navigation', { name: 'Library path' })).toBeDefined();
  });

  it('lists its items and nothing between them', () => {
    render(onScreen(<Trail />));

    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('runs a link on a press', () => {
    const onHome = vi.fn();
    render(onScreen(<Trail onHome={onHome} />));

    fireEvent.click(screen.getByRole('link', { name: 'Home' }));

    expect(onHome).toHaveBeenCalledTimes(1);
  });

  it('announces the page as the current one and offers nothing to press on it', () => {
    render(onScreen(<Trail />));
    const page = screen.getByText('Breadcrumb');

    expect(page.getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('link', { name: 'Breadcrumb' })).toBeNull();
  });

  it('opens a link to the outside as an anchor', () => {
    render(
      onScreen(
        <Breadcrumb.Root>
          <Breadcrumb.Item>
            <Breadcrumb.Link href="https://ui.shadcn.com">Docs</Breadcrumb.Link>
          </Breadcrumb.Item>
        </Breadcrumb.Root>,
      ),
    );

    expect(screen.getByRole('link', { name: 'Docs' }).getAttribute('href')).toBe(
      'https://ui.shadcn.com',
    );
  });

  it('turns a crumb that opens a menu into a button with a chevron after its name', () => {
    render(
      onScreen(
        <Breadcrumb.Root>
          <Breadcrumb.Item>
            <Breadcrumb.Link expanded={false} onPress={() => {}}>
              Components
            </Breadcrumb.Link>
          </Breadcrumb.Item>
        </Breadcrumb.Root>,
      ),
    );
    const crumb = screen.getByRole('button', { name: 'Components' });

    expect(crumb.getAttribute('aria-expanded')).toBe('false');
    expect(crumb.querySelector('svg')).not.toBeNull();
  });

  it('names an ellipsis crumb by its label and draws no chevron beside it', () => {
    render(
      onScreen(
        <Breadcrumb.Root>
          <Breadcrumb.Item>
            <Breadcrumb.Link expanded={false} label="Toggle menu" onPress={() => {}}>
              <Breadcrumb.Ellipsis />
            </Breadcrumb.Link>
          </Breadcrumb.Item>
        </Breadcrumb.Root>,
      ),
    );
    const crumb = screen.getByRole('button', { name: 'Toggle menu' });

    expect(crumb.querySelectorAll('svg')).toHaveLength(1);
  });

  it('refuses a part outside its Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Breadcrumb.Separator />)).toThrow(
      '<Breadcrumb.Separator> must be used inside <Breadcrumb.Root>',
    );
  });
});

describe('<Breadcrumb> under a remote', () => {
  it('walks from link to link with Right, passing over the separators', () => {
    render(onScreen(<Trail />, { remote: true }));
    press('ArrowRight');

    press('ArrowRight');

    expect(wearsRing(screen.getByRole('link', { name: 'Components' }))).toBe(true);
  });

  it('stops at the last link, since the page takes no focus', () => {
    render(onScreen(<Trail />, { remote: true }));
    press('ArrowRight');
    press('ArrowRight');

    press('ArrowRight');

    expect(wearsRing(screen.getByRole('link', { name: 'Components' }))).toBe(true);
  });

  it('runs a link on OK', () => {
    const onHome = vi.fn();
    render(onScreen(<Trail onHome={onHome} />, { remote: true }));
    press('ArrowRight');

    press('Enter');

    expect(onHome).toHaveBeenCalledTimes(1);
  });
});
