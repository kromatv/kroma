// @vitest-environment jsdom

// The generic settings renderer behind every admin settings page and the VPN
// / Acquisition module pages. It writes optimistically: a row shows the new
// value immediately, and a failed PUT does not take the page down.

import { KromaApiError } from '@kromatv/client';
import type { SettingGroup } from '@kromatv/client/admin';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, rowHolding, windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const inputHost = createInputTestHost();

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
  const view = inputHost.render(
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

  it('copies a value nobody can edit in one press, and offers nothing to copy where there is none', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    mount([
      group([
        { kind: 'value', value: 'e734f6d4', label: 'Statistics ID' },
        { kind: 'value', value: null, label: 'Nothing' },
      ]),
    ]);

    fireEvent.click(await screen.findByLabelText('Copy: Statistics ID'));

    expect(await screen.findByLabelText('Copied')).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith('e734f6d4');
    expect(screen.queryByLabelText('Copy: Nothing')).toBeNull();
    Reflect.deleteProperty(navigator, 'clipboard');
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
  beforeEach(() => {
    windowWidth(1200);
  });

  afterEach(() => {
    windowWidth(0);
  });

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

  it('names each option by the label the server gave it, in the order it gave them', async () => {
    const { container } = mount([
      group([
        {
          kind: 'select',
          value: 'off',
          options: ['off', 'chapters', 'fingerprint'],
          optionLabels: ['Off', 'Chapters', 'Fingerprint'],
        },
      ]),
    ]);
    await waitFor(() => expect(container.textContent).toContain('Row 0'));

    press(screen.getByRole('combobox'));

    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
      'Off',
      'Chapters',
      'Fingerprint',
    ]);
  });

  const percents = group([
    { kind: 'select', value: '5', options: ['0', '5'], optionLabels: ['0%', '5%'] },
  ]);

  it('shows the chosen option by its label', async () => {
    const { container } = mount([percents]);

    await waitFor(() => expect(container.textContent).toContain('Row 0'));

    expect(screen.getByRole('combobox').textContent).toContain('5%');
  });

  it('saves the value a labelled option stands for', async () => {
    const { container, admin } = mount([percents]);
    await waitFor(() => expect(container.textContent).toContain('Row 0'));

    press(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: '0%' }));

    await waitFor(() => expect(admin.updateSettings).toHaveBeenCalledWith({ k0: '0' }));
  });

  it('keeps a stored value the labelled list no longer offers under its own name', async () => {
    const { container } = mount([
      group([{ kind: 'select', value: 'amf', options: ['Auto'], optionLabels: ['Automatic'] }]),
    ]);
    await waitFor(() => expect(container.textContent).toContain('Row 0'));

    press(screen.getByRole('combobox'));

    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
      'amf',
      'Automatic',
    ]);
  });

  it('shows the chosen region by its name', async () => {
    const { container } = mount([
      group([{ kind: 'select', value: 'CA-QC', options: ['Auto', 'CA-QC'], names: 'region' }]),
    ]);

    await waitFor(() => expect(container.textContent).toContain('Row 0'));

    expect(screen.getByRole('combobox').textContent).toContain('Quebec');
  });
});

const REASON = 'This folder holds the library Films.';
const refusing = () => ({
  updateSettings: vi.fn(async () => {
    throw new KromaApiError(409, 'PUT failed', { error: REASON });
  }),
});

const textField = (container: HTMLElement) => container.querySelector('input') as HTMLInputElement;

describe('text rows', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  afterEach(() => {
    windowWidth(0);
  });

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

  it('says why the server refused a value and shows the stored one again', async () => {
    const { container } = mount([name], { over: refusing() });
    await waitFor(() => expect(textField(container)).not.toBeNull());

    fireEvent.change(textField(container), { target: { value: 'salon' } });
    fireEvent.blur(textField(container));

    expect(await screen.findByText(REASON)).toBeTruthy();
    await waitFor(() => expect(textField(container).value).toBe('kroma'));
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

describe('row layout', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it.each([390, 1200])('keeps a select beside its label %ipx wide', async (width) => {
    windowWidth(width);

    mount([language(['fr', 'en'])]);
    const control = await screen.findByRole('combobox');

    expect(rowHolding(control, 'Language')).not.toBeNull();
  });

  it('keeps a toggle beside its label on a phone', async () => {
    windowWidth(390);

    mount([group([{ label: 'Scan', kind: 'toggle', value: true }])]);
    const control = await screen.findByRole('switch', { name: 'Scan' });

    expect(rowHolding(control, 'Scan')).not.toBeNull();
  });

  it('runs a hint the whole width of the line, under its label and control, on a phone', async () => {
    windowWidth(390);

    mount([group([{ label: 'Scan', kind: 'toggle', value: true, desc: 'Looks every night' }])]);
    const control = await screen.findByRole('switch', { name: 'Scan' });

    const row = rowHolding(control, 'Scan');
    expect(row?.textContent).not.toContain('Looks every night');
    expect(row?.parentElement?.textContent).toContain('Looks every night');
  });

  it('keeps a hint under its label, beside the control, on a wide screen', async () => {
    windowWidth(1200);

    mount([group([{ label: 'Scan', kind: 'toggle', value: true, desc: 'Looks every night' }])]);
    const control = await screen.findByRole('switch', { name: 'Scan' });

    expect(rowHolding(control, 'Scan')?.textContent).toContain('Looks every night');
  });

  it('heads each group above its card and says what it is for under it', async () => {
    mount([{ ...group([{ label: 'Scan', kind: 'toggle', value: true }]), desc: 'How scans run' }]);
    const control = await screen.findByRole('switch', { name: 'Scan' });

    const heading = screen.getByRole('heading', { name: 'General' });
    const footer = screen.getByText('How scans run');
    expect(
      heading.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(control.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

async function sheetTitled(label: string): Promise<HTMLElement> {
  const sheet = await screen.findByRole('dialog', { name: label });
  inputHost.clearPressGuard();
  return sheet;
}

describe('on a compact width', () => {
  beforeEach(() => {
    windowWidth(390);
  });

  afterEach(() => {
    windowWidth(0);
    inputHost.clearInputHolds();
    inputHost.clearPressGuard();
  });

  const name = group([
    { kind: 'text', value: 'kroma', label: 'Server name', desc: 'Seen by guests' },
  ]);

  it('reads a text setting on its line, with no field in the way', async () => {
    const { container } = mount([name]);

    const line = await screen.findByRole('button', { name: 'Server name: kroma' });

    expect(line.textContent).toContain('kroma');
    expect(container.querySelector('input')).toBeNull();
  });

  it('says an empty text setting is not set', async () => {
    mount([group([{ kind: 'text', value: '', label: 'Public address' }])]);

    expect(await screen.findByRole('button', { name: 'Public address: Not set' })).toBeTruthy();
  });

  it('edits it in a sheet titled with its label, and saves what was typed', async () => {
    const { admin } = mount([name]);

    fireEvent.click(await screen.findByRole('button', { name: 'Server name: kroma' }));
    const sheet = await sheetTitled('Server name');
    expect(sheet.textContent).toContain('Seen by guests');
    fireEvent.change(within(sheet).getByRole('textbox'), {
      target: { value: 'salon' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(admin.updateSettings).toHaveBeenCalledWith({ k0: 'salon' }));
  });

  it('says under the setting why the server refused what the sheet saved', async () => {
    mount([group([{ kind: 'text', value: 'kroma', label: 'Server name' }])], { over: refusing() });
    fireEvent.click(await screen.findByRole('button', { name: 'Server name: kroma' }));
    const sheet = await sheetTitled('Server name');
    fireEvent.change(within(sheet).getByRole('textbox'), { target: { value: 'salon' } });

    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(REASON)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Server name: kroma' })).toBeTruthy();
  });

  it('sends nothing when the sheet is cancelled', async () => {
    const { admin } = mount([name]);

    fireEvent.click(await screen.findByRole('button', { name: 'Server name: kroma' }));
    const sheet = await sheetTitled('Server name');
    fireEvent.change(within(sheet).getByRole('textbox'), {
      target: { value: 'salon' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(admin.updateSettings).not.toHaveBeenCalled();
  });

  it('never shows a stored key, only that one is set', async () => {
    mount([secret(true)]);

    fireEvent.click(await screen.findByRole('button', { name: 'Auth key: Configured' }));
    const sheet = await sheetTitled('Auth key');

    expect(within(sheet).getByRole('textbox')).toHaveProperty('value', '');
  });

  it('saves a pasted key from the sheet and keeps it out of the page', async () => {
    const { container, admin } = mount([secret(false)]);

    fireEvent.click(await screen.findByRole('button', { name: 'Auth key: Not set' }));
    const sheet = await sheetTitled('Auth key');
    fireEvent.change(within(sheet).getByRole('textbox'), {
      target: { value: '-----BEGIN PRIVATE KEY-----' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(admin.updateSettings).toHaveBeenCalledWith({ k0: '-----BEGIN PRIVATE KEY-----' }),
    );
    expect(await screen.findByRole('button', { name: 'Auth key: Configured' })).toBeTruthy();
    expect(container.textContent).not.toContain('BEGIN PRIVATE KEY');
  });

  it('clears a stored key from its sheet', async () => {
    const { admin } = mount([secret(true)]);

    fireEvent.click(await screen.findByRole('button', { name: 'Auth key: Configured' }));
    await sheetTitled('Auth key');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    await waitFor(() => expect(admin.updateSettings).toHaveBeenCalledWith({ k0: '' }));
  });
});
