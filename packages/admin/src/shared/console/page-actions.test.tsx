// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { ConsoleToolbar } from '#admin/shared/console/console-toolbar.component';
import { type PageAction, PageActions } from '#admin/shared/console/page-actions.component';
import { ConsoleSearch } from '#admin/shared/console/table-console';

const inputHost = createInputTestHost();
const KEYBOARD = { entry: { physicalKeyboard: true } };

afterEach(() => {
  cleanup();
  windowWidth(0);
});

function actions() {
  const invite: PageAction = { label: 'Invite', icon: 'plus', onPress: vi.fn() };
  const kids: PageAction = { label: 'Add a Kids profile', icon: 'mood-kid', onPress: vi.fn() };
  const upload: PageAction = { label: 'Upload', icon: 'upload', onPress: vi.fn() };
  return { invite, kids, upload };
}

function press(element: Element) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

describe("a console page's actions", () => {
  it('are each a button at desk width, the primary one last', () => {
    windowWidth(1200);
    const { invite, kids } = actions();

    inputHost.render(
      <ConsoleStage>
        <PageActions primary={invite} more={[kids]} />
      </ConsoleStage>,
    );

    const names = screen.getAllByRole('button').map((one) => one.getAttribute('aria-label'));
    expect(names).toEqual(['Add a Kids profile', 'Invite']);
  });

  it('keep the primary one as a button on a phone and the others in a menu', () => {
    windowWidth(390);
    const { invite, kids, upload } = actions();
    inputHost.render(
      <ConsoleStage>
        <PageActions primary={invite} more={[kids, upload]} />
      </ConsoleStage>,
    );

    expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull();
    press(screen.getByRole('button', { name: 'More actions' }));
    press(screen.getByRole('menuitem', { name: 'Upload' }));

    expect(upload.onPress).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Invite' })).toBeTruthy();
  });

  it('show a lone secondary action as its own button on a phone', () => {
    windowWidth(390);
    const { upload } = actions();

    inputHost.render(
      <ConsoleStage>
        <PageActions more={[upload]} />
      </ConsoleStage>,
    );

    press(screen.getByRole('button', { name: 'Upload' }));
    expect(upload.onPress).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'More actions' })).toBeNull();
  });

  it('put a waiting action out of reach in the menu', () => {
    windowWidth(390);
    const { invite, upload } = actions();
    inputHost.render(
      <ConsoleStage>
        <PageActions primary={invite} more={[{ ...upload, loading: true }, actions().kids]} />
      </ConsoleStage>,
    );

    press(screen.getByRole('button', { name: 'More actions' }));
    press(screen.getByRole('menuitem', { name: 'Upload' }));

    expect(upload.onPress).not.toHaveBeenCalled();
  });
});

describe('a console toolbar on a phone', () => {
  it('keeps the search, the filters and the actions on one line, the actions as glyphs', () => {
    windowWidth(390);
    const { invite, kids } = actions();

    inputHost.render(
      <ConsoleStage>
        <KitProvider config={KEYBOARD}>
          <ConsoleToolbar
            search={<ConsoleSearch value="" onChange={vi.fn()} placeholder="Search titles" />}
            actions={<PageActions primary={invite} more={[kids]} />}
          />
        </KitProvider>
      </ConsoleStage>,
    );

    const search = screen.getByPlaceholderText('Search titles');
    const add = screen.getByRole('button', { name: 'Invite' });
    let line = search.parentElement;
    while (line && !line.contains(add)) {
      line = line.parentElement;
    }
    expect(line ? getComputedStyle(line).flexWrap : '').not.toBe('wrap');
    expect(add.textContent).toBe('');
  });

  it('labels its actions where no search shares the line', () => {
    windowWidth(390);
    const { invite } = actions();

    inputHost.render(
      <ConsoleStage>
        <ConsoleToolbar actions={<PageActions primary={invite} />} />
      </ConsoleStage>,
    );

    expect(screen.getByRole('button', { name: 'Invite' }).textContent).toBe('Invite');
  });
});
