import { KromaApiError } from '@kromatv/client';
import type { RulesUpdate } from '@kromatv/client/network';
import { ConfirmHost, KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RULES_VIEW } from '#admin/shared/network/network.fixture';
import { RuleEditor } from '#admin/features/network/network-rule-editor.component';

const api = vi.hoisted(() => ({
  rules: vi.fn(),
  saveRules: vi.fn(),
  modules: vi.fn(),
}));

vi.mock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAdminHost: () => ({
    client: {
      network: { rules: api.rules, saveRules: api.saveRules },
    },
  }),
  useModules: () => api.modules(),
}));

function Providers({ children }: Readonly<{ children?: ReactNode }>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={queryClient}>
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        {onScreen(<ConfirmHost>{children}</ConfirmHost>)}
      </KitProvider>
    </QueryClientProvider>
  );
}

const inputHost = createInputTestHost();

const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};

const pickPreset = async () => {
  press('Presets');
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Everything through the VPN' }));
};

const ids = (update: RulesUpdate) => update.rules.map((rule) => rule.id);

function pressLast(scope: HTMLElement, name: string) {
  const button = within(scope).getAllByRole('button', { name }).at(-1);
  if (!button) {
    throw new Error(`no ${name} button`);
  }
  fireEvent.click(button);
}

async function mount(onDirtyChange = vi.fn()) {
  inputHost.render(<RuleEditor onDirtyChange={onDirtyChange} />, { wrapper: Providers });
  await screen.findByText('*.doubleclick.net');
  return onDirtyChange;
}

beforeEach(() => {
  api.rules.mockResolvedValue(structuredClone(RULES_VIEW));
  api.saveRules.mockResolvedValue(undefined);
  api.modules.mockReturnValue([{ id: 'tv.kroma.torrents', name: 'Torrent downloads' }]);
});

describe('the rule editor', () => {
  it.each([
    ['allow' as const, /^Everything goes out direct\./],
    ['block' as const, /^Everything is blocked\./],
  ])('says what no rule means where the default is to %s', async (defaultAction, said) => {
    api.rules.mockResolvedValue({ ...RULES_VIEW, defaultAction, rules: [] });
    inputHost.render(<RuleEditor onDirtyChange={vi.fn()} />, { wrapper: Providers });

    expect(await screen.findByText(said)).toBeTruthy();
  });

  it('names a module by the name its manifest gives', async () => {
    await mount();

    expect(await screen.findByText('Torrent downloads')).toBeTruthy();
  });

  it('keeps the presets and the add button on a line of their own under the title on a phone', async () => {
    await mount();

    const line = screen.getByRole('button', { name: 'Add a rule' }).parentElement;
    expect(line?.contains(screen.getByRole('button', { name: 'Presets' }))).toBe(true);
    expect(line?.textContent).toBe('PresetsAdd a rule');
  });

  it('holds the save back until something changes', async () => {
    await mount();

    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('aria-disabled')).toBe('true');
  });

  it('saves the list in its new order after a rule moves down', async () => {
    await mount();

    press('Move rule 1 down');
    press('Save');

    await waitFor(() => expect(api.saveRules).toHaveBeenCalledTimes(1));
    expect(ids(api.saveRules.mock.calls[0]?.[0])).toEqual(['r-2', 'r-1']);
  });

  it('tells the page it holds unsaved edits', async () => {
    const onDirtyChange = await mount();

    press('Move rule 1 down');

    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));
  });

  it('shows why the server refused the list', async () => {
    api.saveRules.mockRejectedValue(
      new KromaApiError(400, 'PUT failed (400)', {
        error: 'A rule names a host that cannot exist.',
        code: 'error.networkRuleHost',
      }),
    );
    await mount();

    press('Move rule 1 down');
    press('Save');

    expect(await screen.findByText('A rule names a host that cannot exist.')).toBeTruthy();
  });

  it('replaces the list with a preset once the admin agrees', async () => {
    await mount();

    await pickPreset();
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Replace' }));
    await waitForElementToBeRemoved(() => screen.queryByText('*.doubleclick.net'));
    press('Save');

    await waitFor(() => expect(api.saveRules).toHaveBeenCalledTimes(1));
    expect(api.saveRules.mock.calls[0]?.[0]).toMatchObject({
      defaultAction: 'allow',
      rules: [{ caller: null, purpose: null, host: null, action: 'vpn' }],
    });
  });

  it('adds a rule written in the dialog at the end of the list', async () => {
    await mount();

    press('Add a rule');
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Host'), {
      target: { value: 'tracker.example' },
    });
    const addButton = within(dialog).getAllByRole('button', { name: 'Add a rule' }).at(-1);
    if (!addButton) {
      throw new Error('no add button');
    }
    fireEvent.click(addButton);
    press('Save');

    await waitFor(() => expect(api.saveRules).toHaveBeenCalledTimes(1));
    expect(ids(api.saveRules.mock.calls[0]?.[0])).toEqual(['r-1', 'r-2', 'r-3']);
  });

  it('writes an edited rule back in its place', async () => {
    await mount();

    press('Edit rule 2');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit rule')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Note'), { target: { value: 'Ads' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }));
    press('Save');

    await waitFor(() => expect(api.saveRules).toHaveBeenCalledTimes(1));
    const sent: RulesUpdate = api.saveRules.mock.calls[0]?.[0];
    expect(ids(sent)).toEqual(['r-1', 'r-2']);
    expect(sent.rules[1]).toMatchObject({ host: '*.doubleclick.net', note: 'Ads' });
  });

  it('keeps the dialog open on a host that cannot exist, and says why', async () => {
    await mount();

    press('Add a rule');
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Host'), { target: { value: 'not a host' } });
    pressLast(dialog, 'Add a rule');

    expect(
      await within(dialog).findByText(
        'Write a name like example.org, or *.example.org for the whole domain.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('deletes a rule once the admin agrees', async () => {
    await mount();

    press('Delete rule 1');
    const question = await screen.findByRole('dialog');
    fireEvent.click(within(question).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Torrent downloads')).toBeNull());
    press('Save');

    await waitFor(() => expect(api.saveRules).toHaveBeenCalledTimes(1));
    expect(ids(api.saveRules.mock.calls[0]?.[0])).toEqual(['r-2']);
  });

  it.each<[string, () => Promise<void> | void]>([
    ['a preset', pickPreset],
    ['deleting a rule', () => press('Delete rule 1')],
  ])('leaves the list as it is when the admin backs out of %s', async (_name, ask) => {
    await mount();

    await ask();
    const question = await screen.findByRole('dialog');
    fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Torrent downloads')).toBeTruthy();
    expect(screen.queryByText('Unsaved changes')).toBeNull();
  });

  it('puts the stored list back when the edits are discarded', async () => {
    const onDirtyChange = await mount();
    press('Move rule 1 down');
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));

    press('Cancel');

    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
    expect(screen.queryByText('Unsaved changes')).toBeNull();
  });

  it('says what happens to everything while no rule is written', async () => {
    api.rules.mockResolvedValue({
      ...structuredClone(RULES_VIEW),
      defaultAction: 'block',
      rules: [],
    });

    inputHost.render(<RuleEditor onDirtyChange={vi.fn()} />, { wrapper: Providers });

    expect(
      await screen.findByText('Everything is blocked. Add a rule or start from a preset.'),
    ).toBeTruthy();
  });

  it('says the list could not load', async () => {
    api.rules.mockRejectedValue(
      new KromaApiError(503, 'GET failed (503)', { error: 'Hors ligne' }),
    );

    inputHost.render(<RuleEditor onDirtyChange={vi.fn()} />, { wrapper: Providers });

    expect(await screen.findByText('Hors ligne')).toBeTruthy();
  });
});
