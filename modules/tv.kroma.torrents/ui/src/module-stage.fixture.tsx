import { AdminHostProvider, brandedId, useAdminHost } from '@kromatv/module-sdk';
import { type Answers, type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { ConfirmHost, KitProvider, Toaster } from '@kromatv/ui/kit';
import { createInputTestHost, layout } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { type ReactNode, useMemo } from 'react';

const inputHost = createInputTestHost();

const TASKS_TO_SETTLE = 6;

interface StageOptions {
  answers?: Answers;
  permissions?: readonly string[];
}

function SignedIn({
  permissions,
  children,
}: Readonly<{ permissions: readonly string[]; children: ReactNode }>) {
  const host = useAdminHost();
  const value = useMemo(
    () => ({
      ...host,
      user: {
        id: brandedId('UserId').parse('u1'),
        email: 'admin@kroma.test',
        username: 'admin',
        permissions: [...permissions],
        createdAt: '2026-01-01T00:00:00Z',
        hasPin: false,
      },
    }),
    [host, permissions],
  );
  return <AdminHostProvider value={value}>{children}</AdminHostProvider>;
}

/** Renders `ui` the way the console does, for a user who holds `permissions`,
 *  and returns before the first answer lands: what is on screen is what a
 *  person sees while the page loads. */
export function mount(
  ui: ReactNode,
  { answers = {}, permissions = [] }: StageOptions = {},
): ModuleHost {
  const host = moduleHost(answers);
  inputHost.render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <ConfirmHost>
        <SignedIn permissions={permissions}>{ui}</SignedIn>
      </ConfirmHost>
      <Toaster />
    </KitProvider>,
    { wrapper: host.wrapper },
  );
  return host;
}

/** {@link mount}, once every answer it asks for has landed. */
export async function open(ui: ReactNode, options?: StageOptions): Promise<ModuleHost> {
  const host = mount(ui, options);
  await settle();
  return host;
}

async function letTasksRun(count: number): Promise<void> {
  if (count > 0) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    await letTasksRun(count - 1);
  }
}

/** Lets the answers in flight land, and what they ask for in turn. */
export function settle(): Promise<void> {
  return act(() => letTasksRun(TASKS_TO_SETTLE));
}

/** Gives every box on screen a size, as a first layout pass does, so what waits
 *  on its own measure (a kit `Grid`) draws its cells. */
export function measure(): void {
  act(() => {
    for (const node of document.querySelectorAll('div')) {
      if (Reflect.get(node, '__reactLayoutHandler')) {
        layout(node, { width: 1000, height: 600 });
      }
    }
  });
}

/** Presses the control named `name`, and lets what it asked for land. */
export async function press(name: string): Promise<void> {
  await pressOn(screen.getByLabelText(name, { selector: ':not(input)' }));
}

/** {@link press}, for a control a test already holds. */
export async function pressOn(control: Element): Promise<void> {
  inputHost.clearPressGuard();
  fireEvent.click(control);
  await settle();
}

/** Dismisses what is open the way Escape or a remote's Back does. */
export async function back(): Promise<void> {
  fireEvent.keyDown(document.body, { key: 'Escape' });
  await settle();
}

/** Types `value` in the field named `name`. */
export function fill(name: string, value: string): void {
  fireEvent.change(screen.getByLabelText(name, { selector: 'input' }), { target: { value } });
}
