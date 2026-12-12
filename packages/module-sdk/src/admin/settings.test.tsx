// @vitest-environment jsdom

// The generic settings renderer behind every admin settings page and the VPN
// / Acquisition module pages. It writes optimistically: a row shows the new
// value immediately, and a failed PUT does not take the page down.

import type { SettingGroup } from '@kromatv/client/admin';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminHostProvider } from './context';
import { SettingsView } from './settings.component';

const group = (rows: Partial<SettingGroup['rows'][number]>[]): SettingGroup =>
  ({
    title: 'General',
    rows: rows.map((r, i) => ({
      key: `k${i}`,
      label: `Row ${i}`,
      kind: 'value',
      value: '',
      applied: true,
      ...r,
    })),
  }) as SettingGroup;

function mount(
  groups: SettingGroup[],
  {
    perms = ['settings.manage'],
    over = {},
  }: { perms?: string[]; over?: Record<string, unknown> } = {},
) {
  const admin = {
    settings: vi.fn(async () => ({ groups })),
    updateSettings: vi.fn(async () => undefined),
    ...over,
  };
  const client = { admin };
  const wrap = ({ children }: { children: ReactNode }) => (
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <I18nProvider locale="en">
        <AdminHostProvider value={{ client, user: { permissions: perms } } as never}>
          {children}
        </AdminHostProvider>
      </I18nProvider>
    </KitProvider>
  );
  const view = render(
    <SettingsView
      view="general"
      titleKey={'admin.serverSettings' as never}
      subtitleKey={'admin.serverSettings' as never}
    />,
    { wrapper: wrap },
  );
  return { ...view, admin };
}

// jsdom types on a real keyboard, so the kit entries render real inputs.

// react-native-web's press responder fires on the keyUp that follows a keyDown,
// so a keyboard press is both halves.
function press(el: HTMLElement) {
  el.focus();
  fireEvent.keyDown(el, { key: 'Enter' });
  fireEvent.keyUp(el, { key: 'Enter' });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('access', () => {
  // The server enforces it too; denying here avoids rendering a page whose
  // every call would 403.
  it('denies the page without settings.manage', () => {
    const { admin } = mount([group([{}])], { perms: ['playback'] });
    expect(admin.settings).not.toHaveBeenCalled();
  });

  it('renders for a settings manager', async () => {
    const { container } = mount([group([{ label: 'Server name' }])]);
    await waitFor(() => expect(container.textContent).toContain('Server name'));
  });
});

describe('rendering', () => {
  it('shows each group and its description', async () => {
    const { container } = mount([
      { ...group([{}]), title: 'Network', desc: 'How the server is reached' },
    ]);
    await waitFor(() => expect(container.textContent).toContain('Network'));
    expect(container.textContent).toContain('How the server is reached');
  });

  it('draws a toggle for a boolean row', async () => {
    const { container } = mount([group([{ kind: 'toggle', value: true, label: 'Enable scan' }])]);
    await waitFor(() => expect(container.textContent).toContain('Enable scan'));
  });

  // A setting the server took but has not applied yet says so, rather than
  // looking identical to one that is live.
  it('marks a row that is stored but not yet applied', async () => {
    const { container } = mount([group([{ kind: 'toggle', value: true, applied: false }])]);
    await waitFor(() => expect(container.textContent).toContain('Row 0'));
    expect(container.textContent).toContain('preference saved');
  });

  it('does not mark a plain value row, which has nothing to apply', async () => {
    const { container } = mount([group([{ kind: 'value', applied: false }])]);
    await waitFor(() => expect(container.textContent).toContain('Row 0'));
    expect(container.textContent).not.toContain('preference saved');
  });

  it('prints a value row that is not a string', async () => {
    const { container } = mount([
      group([
        { kind: 'value', value: 4040, label: 'Port' },
        { kind: 'value', value: { host: 'nas' }, label: 'Peer' },
        { kind: 'value', value: null, label: 'Nothing' },
      ]),
    ]);
    await waitFor(() => expect(container.textContent).toContain('Port'));
    expect(container.textContent).toContain('4040');
    // An object would otherwise read as "[object Object]".
    expect(container.textContent).toContain('{"host":"nas"}');
  });

  it('asks the server for the view it was given', async () => {
    const { admin } = mount([]);
    await waitFor(() => expect(admin.settings).toHaveBeenCalledWith('general'));
  });

  // Embedded under another page (the VPN card), the header would be a second
  // title on the same screen.
  it('omits the header when embedded', async () => {
    const client = {
      admin: {
        settings: vi.fn(async () => ({ groups: [group([{}])] })),
        updateSettings: vi.fn(async () => undefined),
      },
    };
    const { container } = render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <AdminHostProvider
            value={{ client, user: { permissions: ['settings.manage'] } } as never}
          >
            <SettingsView
              view="vpn"
              titleKey={'admin.settings' as never}
              subtitleKey={'admin.settings' as never}
              embedded
            />
          </AdminHostProvider>
        </I18nProvider>
      </KitProvider>,
    );
    await waitFor(() => expect(container.textContent).toContain('Row 0'));
    expect(container.textContent).not.toContain('Saved');
  });
});

const secret = (configured: boolean) =>
  group([{ kind: 'secret', value: '', configured, label: 'Auth key' }]);

const secretField = (container: HTMLElement) =>
  container.querySelector('textarea') as HTMLTextAreaElement;

// A `secret` row holds an APNs signing key or a Firebase service account. The
// server never sends one back, so the two things that must hold are that a
// pasted key does not survive in the page, and that walking past the field
// cannot erase a working one.
describe('secret rows', () => {
  it('says whether a key is stored, without showing it', async () => {
    const { container } = mount([secret(true)]);
    await waitFor(() => expect(container.textContent).toContain('Auth key'));
    expect(container.textContent).toContain('Configured');
    expect(secretField(container).value).toBe('');
  });

  it('reports an unset key rather than looking the same as a set one', async () => {
    const { container } = mount([secret(false)]);
    await waitFor(() => expect(container.textContent).toContain('Auth key'));
    expect(container.textContent).toContain('Not set');
  });

  it('sends a pasted key once, then forgets it', async () => {
    const { container, admin } = mount([secret(false)]);
    await waitFor(() => expect(container.textContent).toContain('Auth key'));
    const input = secretField(container);
    fireEvent.change(input, { target: { value: '-----BEGIN PRIVATE KEY-----' } });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(admin.updateSettings).toHaveBeenCalledWith({ k0: '-----BEGIN PRIVATE KEY-----' }),
    );
    // Not left in the textarea, and not written back into the row's value by the
    // optimistic update either.
    expect(secretField(container).value).toBe('');
    expect(container.textContent).not.toContain('BEGIN PRIVATE KEY');
    expect(container.textContent).toContain('Configured');
  });

  // The whole reason blur does not commit blindly: tabbing through the form
  // would otherwise silently turn iOS push off.
  it('does not erase a stored key when the secretField is left empty', async () => {
    const { container, admin } = mount([secret(true)]);
    await waitFor(() => expect(container.textContent).toContain('Auth key'));
    fireEvent.blur(secretField(container));
    fireEvent.change(secretField(container), { target: { value: '   ' } });
    fireEvent.blur(secretField(container));
    expect(admin.updateSettings).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Configured');
  });

  // ...which means removing one has to be deliberate.
  it('clears a stored key on an explicit request', async () => {
    const { container, admin } = mount([secret(true)]);
    await waitFor(() => expect(container.textContent).toContain('Auth key'));
    const clear = [...container.querySelectorAll('[role="button"]')].find((b) =>
      b.textContent?.includes('Clear'),
    );
    fireEvent.click(clear as HTMLElement);
    await waitFor(() => expect(admin.updateSettings).toHaveBeenCalledWith({ k0: '' }));
    expect(container.textContent).toContain('Not set');
  });
});

const language = (options: string[], value = 'fr') =>
  group([{ kind: 'select', value, options, label: 'Language' }]);

describe('select rows', () => {
  it('saves the option that was picked', async () => {
    const { container, admin } = mount([language(['fr', 'en'])]);
    await waitFor(() => expect(container.textContent).toContain('Language'));

    press(screen.getByRole('combobox'));
    fireEvent.click(screen.getAllByRole('option')[1] as HTMLElement);
    await waitFor(() => expect(admin.updateSettings).toHaveBeenCalledWith({ k0: 'en' }));
  });

  // A stored setting the schema no longer names would otherwise fall to the
  // placeholder, reading as a setting nobody ever made.
  it('keeps a stored value the list no longer offers', async () => {
    const { container } = mount([language(['fr', 'en'], 'sv')]);
    await waitFor(() => expect(container.textContent).toContain('Language'));

    press(screen.getByRole('combobox'));
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(['sv', 'fr', 'en']);
  });

  it.each([
    ['region', ['Auto', 'DE', 'CA-QC', 'AR'], ['Auto', 'Argentina', 'Germany', 'Quebec']],
    [
      'language',
      ['Auto', 'fr-FR', 'en-US', 'ko'],
      ['Auto', 'English (United States)', 'French (France)', 'Korean'],
    ],
  ] as const)(
    'names each %s option for the reader, sorted by name after the options that are not codes',
    async (names, options, shown) => {
      const { container } = mount([
        group([{ kind: 'select', value: 'Auto', options: [...options], names }]),
      ]);
      await waitFor(() => expect(container.textContent).toContain('Row 0'));

      press(screen.getByRole('combobox'));

      expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(shown);
    },
  );

  it('shows the chosen region by its name', async () => {
    const { container } = mount([
      group([{ kind: 'select', value: 'CA-QC', options: ['Auto', 'CA-QC'], names: 'region' }]),
    ]);

    await waitFor(() => expect(container.textContent).toContain('Row 0'));

    expect(screen.getByRole('combobox').textContent).toContain('Quebec');
  });
});

const textField = (container: HTMLElement) => container.querySelector('input') as HTMLInputElement;

describe('text rows', () => {
  const name = group([{ kind: 'text', value: 'kroma', label: 'Server name' }]);

  it('commits what was typed when the textField is left', async () => {
    const { container, admin } = mount([name]);
    await waitFor(() => expect(textField(container)).not.toBeNull());

    // The row holds a draft and commits it against the value it was given, so
    // the typing has to have landed before the blur means anything.
    const input = textField(container);
    fireEvent.change(input, { target: { value: 'salon' } });
    await waitFor(() => expect(input.value).toBe('salon'));

    fireEvent.blur(input);
    await waitFor(() => expect(admin.updateSettings).toHaveBeenCalledWith({ k0: 'salon' }));
  });

  it('says nothing when the textField is left as it was found', async () => {
    const { container, admin } = mount([name]);
    await waitFor(() => expect(textField(container)).not.toBeNull());

    fireEvent.blur(textField(container));
    expect(admin.updateSettings).not.toHaveBeenCalled();
  });
});

const scan = group([{ kind: 'toggle', value: false, label: 'Scan' }]);

async function save(container: HTMLElement) {
  await waitFor(() => expect(container.textContent).toContain('Scan'));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  fireEvent.click(screen.getByRole('switch', { name: 'Scan' }));
  await vi.waitFor(() => expect(container.textContent).toContain('Saved'));
}

describe('saved notice', () => {
  it('goes away on its own once a save lands', async () => {
    const { container } = mount([scan]);
    await save(container);

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(container.textContent).not.toContain('Saved');
  });

  it('leaves no timer behind when the page closes before it goes', async () => {
    const { container, unmount } = mount([scan]);
    await save(container);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('failures', () => {
  it('keeps the page up when a save is refused', async () => {
    const { container, admin } = mount([group([{ kind: 'toggle', value: false, label: 'Scan' }])], {
      over: {
        updateSettings: vi.fn(async () => {
          throw new Error('offline');
        }),
      },
    });
    await waitFor(() => expect(container.textContent).toContain('Scan'));

    fireEvent.click(screen.getByRole('switch', { name: 'Scan' }));
    await waitFor(() => expect(admin.updateSettings).toHaveBeenCalledWith({ k0: true }));
    expect(container.textContent).toContain('Scan');
  });

  it('keeps a control beside its label however long the hint', async () => {
    const { container } = mount([
      group([
        {
          label: 'Redirect',
          desc:
            'Automatically redirect HTTP traffic to HTTPS (no effect while HTTPS is off). ' +
            'The certificate download stays reachable over HTTP. Avoid if some clients ' +
            "can't handle the self-signed certificate. Restart the server to apply.",
          kind: 'toggle',
          value: false,
        },
      ]),
    ]);
    const control = await screen.findByRole('switch', { name: 'Redirect' });
    const row = control.parentElement as HTMLElement;
    expect(getComputedStyle(row).flexWrap).toBe('nowrap');
    expect(container.textContent).toContain('Redirect');
  });

  it('renders an empty page when the fetch fails rather than throwing', async () => {
    const { container } = mount([], {
      over: {
        settings: vi.fn(async () => {
          throw new Error('offline');
        }),
      },
    });
    await waitFor(() => expect(container).toBeTruthy());
    expect(container.textContent).not.toContain('Row 0');
  });
});

function directionAround(control: HTMLElement): string {
  return control.parentElement ? getComputedStyle(control.parentElement).flexDirection : '';
}

describe('row layout', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('lays a select under its label on a phone', async () => {
    windowWidth(390);

    mount([language(['fr', 'en'])]);
    const control = await screen.findByRole('combobox');

    expect(directionAround(control)).toBe('column');
  });

  it('keeps a toggle beside its label on a phone', async () => {
    windowWidth(390);

    mount([group([{ label: 'Scan', kind: 'toggle', value: true }])]);
    const control = await screen.findByRole('switch', { name: 'Scan' });

    expect(directionAround(control)).toBe('row');
  });

  it('keeps a select beside its label at desk width', async () => {
    windowWidth(1200);

    mount([language(['fr', 'en'])]);
    const control = await screen.findByRole('combobox');

    expect(directionAround(control)).toBe('row');
  });
});
