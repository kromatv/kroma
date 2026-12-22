import { type KromaClient, KromaApiError } from '@kromatv/client';
import { User } from '@kromatv/client/accounts';
import { AdminHostProvider, useAdminHost } from '@kromatv/module-sdk';
import { type Answers, type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { type ReactElement, type ReactNode, useState } from 'react';

const KEYBOARD = { entry: { physicalKeyboard: true } };
const TASKS_TO_SETTLE = 6;

const inputHost = createInputTestHost();

interface StageOptions {
  permissions?: readonly string[];
  refusals?: Answers;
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

function refusing(client: KromaClient, refusals: Answers): KromaClient {
  const api: KromaClient['modules']['api'] = (...module) =>
    new Proxy(client.modules.api(...module), {
      get:
        (real, verb) =>
        (path: string, ...rest: readonly unknown[]) => {
          const refusal = refusals[`${String(verb).toUpperCase()} ${path}`];
          return refusal
            ? Promise.reject(new KromaApiError(409, path, refusal))
            : Reflect.apply(Reflect.get(real, verb), real, [path, ...rest]);
        },
    });
  return { ...client, modules: { ...client.modules, api } };
}

function SignedIn({
  permissions,
  refusals,
  children,
}: Readonly<Required<StageOptions> & { children: ReactNode }>) {
  const host = useAdminHost();
  const [value] = useState(() => ({
    ...host,
    client: refusing(host.client, refusals),
    user: viewer(permissions),
  }));
  return (
    <AdminHostProvider value={value}>
      <KitProvider config={KEYBOARD}>{children}</KitProvider>
    </AdminHostProvider>
  );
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

/** Renders `ui` as the console mounts this module, for an account that holds
 *  `permissions`, and returns before the first answer lands. A route named in
 *  `refusals` answers 409 with the body it holds there. */
export function mount(
  ui: ReactElement,
  answers: Answers = {},
  { permissions = ['settings.manage'], refusals = {} }: StageOptions = {},
): ModuleHost {
  const host = moduleHost(answers);
  inputHost.render(
    <SignedIn permissions={permissions} refusals={refusals}>
      {ui}
    </SignedIn>,
    { wrapper: host.wrapper },
  );
  return host;
}

/** {@link mount}, once every answer it asks for has landed. */
export async function open(...stage: Parameters<typeof mount>): Promise<ModuleHost> {
  const host = mount(...stage);
  await settle();
  return host;
}

/** Presses `control`, and lets what it asked for land. */
export async function pressOn(control: Element): Promise<void> {
  inputHost.clearPressGuard();
  fireEvent.click(control);
  await settle();
}

/** {@link pressOn}, for the button named `name`. */
export function press(name: string): Promise<void> {
  return pressOn(screen.getByRole('button', { name }));
}

/** Whether the button named `name` is shown and refuses a press. */
export function isHeld(name: string): boolean {
  return screen.getByRole('button', { name }).getAttribute('aria-disabled') === 'true';
}

/** The select labelled `label`. */
export function select(label: string): HTMLElement {
  return screen.getByRole('combobox', {
    name: (name) => name === label || name.startsWith(`${label}: `),
  });
}

/** Opens the select labelled `label` and lists its options. */
export async function options(label: string): Promise<string[]> {
  await pressOn(select(label));
  return screen.getAllByRole('option').map((option) => option.textContent ?? '');
}

/** Picks the option named `option` in the select labelled `label`. */
export async function pick(label: string, option: string): Promise<void> {
  await options(label);
  await pressOn(screen.getByRole('option', { name: option }));
}

/** Types `value` in the field named `label`. */
export function fill(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label, { selector: 'input, textarea' }), {
    target: { value },
  });
}
