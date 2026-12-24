// @vitest-environment jsdom

import { KitProvider, type PageBar, PageBarContext } from '@kromatv/ui/kit';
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

const shellBar = (): PageBar => ({ name: vi.fn(), title: 'bar', hold: vi.fn() });
const heldBy = ({ hold }: PageBar) => vi.mocked(hold).mock.calls.map(([, item]) => item?.label);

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

describe("a console page's actions under a bar of the shell", () => {
  it('leave the toolbar for the bar with the one thing the page is for, which comes last', () => {
    windowWidth(390);
    const { invite, kids } = actions();
    const over = shellBar();

    inputHost.render(
      <ConsoleStage>
        <PageBarContext value={over}>
          <ConsoleToolbar actions={<PageActions primary={invite} more={[kids]} />} />
        </PageBarContext>
      </ConsoleStage>,
    );

    expect(heldBy(over)).toEqual(['More actions', 'Invite']);
    expect(vi.mocked(over.hold).mock.calls[0]?.[1]?.menu).toMatchObject([{ label: kids.label }]);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('bring no menu along with a lone main action', () => {
    windowWidth(390);
    const over = shellBar();

    inputHost.render(
      <ConsoleStage>
        <PageBarContext value={over}>
          <ConsoleToolbar actions={<PageActions primary={actions().invite} />} />
        </PageBarContext>
      </ConsoleStage>,
    );

    expect(heldBy(over)).toEqual(['Invite']);
  });

  it('stay in a toolbar that has only what goes with its list', () => {
    windowWidth(390);
    const { upload } = actions();
    const over = shellBar();

    inputHost.render(
      <ConsoleStage>
        <PageBarContext value={over}>
          <ConsoleToolbar actions={<PageActions more={[upload]} />} />
        </PageBarContext>
      </ConsoleStage>,
    );

    expect(heldBy(over)).toEqual([]);
    expect(screen.getByRole('button', { name: 'Upload' })).toBeTruthy();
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

    const search = screen.getByLabelText('Search titles');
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
