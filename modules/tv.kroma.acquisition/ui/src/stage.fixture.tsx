import { User } from '@kromatv/client/accounts';
import { AdminHostProvider, type AdminHostValue, useAdminHost } from '@kromatv/module-sdk';
import { type Answers, type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { ConfirmHost, KitProvider, Toaster } from '@kromatv/ui/kit';
import { createInputTestHost, declared } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';

const KEYBOARD = { entry: { physicalKeyboard: true } };

const inputHost = createInputTestHost();

interface Stage extends ModuleHost {
  shownFiles: readonly string[];
}

function ConsoleHost({
  lent,
  children,
}: Readonly<{ lent: Partial<AdminHostValue>; children: ReactNode }>) {
  const host = useAdminHost();
  return (
    <AdminHostProvider value={{ ...host, ...lent }}>
      <KitProvider config={KEYBOARD}>
        <ConfirmHost>{children}</ConfirmHost>
        <Toaster />
      </KitProvider>
    </AdminHostProvider>
  );
}

const viewer = (permissions: readonly string[]) =>
  User.parse({
    id: 'u1',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });

/** Renders `ui` as the console mounts this module, for an account that holds
 *  `permissions`, its server answering with `answers`. `shownFiles` lists each
 *  file the media details dialog was opened on, as `item id: title`. */
export function onStage(
  ui: ReactElement,
  answers: Answers = {},
  permissions: readonly string[] = [],
): Stage {
  const shownFiles: string[] = [];
  const host = moduleHost(answers);
  const openMediaInfo = (itemId: string, title: string) => shownFiles.push(`${itemId}: ${title}`);
  inputHost.render(
    <ConsoleHost lent={{ openMediaInfo, user: viewer(permissions) }}>{ui}</ConsoleHost>,
    { wrapper: host.wrapper },
  );
  inputHost.clearPressGuard();
  return { ...host, shownFiles };
}

/** Presses `element`, past the guard against a second press in one frame. */
export function press(element: Element): void {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

/** Presses the button named `name`. */
export function pressButton(name: string): void {
  press(screen.getByRole('button', { name }));
}

/** Whether the button named `name` is shown and refuses a press. */
export function isHeld(name: string): boolean {
  return screen.getByRole('button', { name }).getAttribute('aria-disabled') === 'true';
}

/** Presses the segment named `name`. */
export function pressSegment(name: string): void {
  press(screen.getByRole('radio', { name }));
}

/** Opens the menu named `menu` and presses its `action`. */
export function chooseIn(menu: string, action: string): void {
  pressButton(menu);
  press(screen.getByRole('menuitem', { name: action }));
}

/** The field named `label`, apart from the row that wears the same name. */
export function fieldOf(label: string): HTMLInputElement | HTMLTextAreaElement {
  return screen.getByLabelText(label, { selector: 'input, textarea' });
}

/** The colour around the field named `label`, which says whether it is wrong. */
export function edge(label: string): string | null {
  const well = fieldOf(label).parentElement;
  return well && declared(well, 'border-top-color');
}

/** Opens the select labelled `label` and lists its options. */
export function openSelect(label: string): string[] {
  const named = (name: string) => name === label || name.startsWith(`${label}: `);
  press(screen.getByRole('combobox', { name: named }));
  return screen.getAllByRole('option').map((option) => option.textContent ?? '');
}

/** Picks the option named `option` in the select labelled `label`. */
export function pick(label: string, option: string): void {
  openSelect(label);
  press(screen.getByRole('option', { name: option }));
}

/** Types `value` in the field named `label`. */
export function fill(label: string, value: string): void {
  fireEvent.change(fieldOf(label), { target: { value } });
}
