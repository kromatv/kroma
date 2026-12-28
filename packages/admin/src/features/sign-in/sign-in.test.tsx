import { User } from '@kromatv/client/accounts';
import { type FlowResult, ProviderId } from '@kromatv/client/sso';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { type TestOutcome, useSignInDraft } from '#admin/features/sign-in/sign-in-draft.hook';
import type { SignInPreviewProps } from '#admin/features/sign-in/sign-in-preview.component';
import { emptyProvider } from '#admin/shared/sign-in/sign-in-form';
import { PRESETS } from '#admin/shared/sign-in/sign-in-presets.fixture';
import { SignInScreen } from '#admin/features/sign-in/sign-in.component';

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };

const HOME = {
  kind: 'oidc',
  id: 'p0',
  enabled: true,
  label: 'Home',
  preset: 'keycloak',
  icon: 'home',
  issuer: 'https://id.example/realms/home',
  clientId: 'kroma',
  hasSecret: true,
  scopes: [],
  groupClaim: 'groups',
  requiredGroups: [],
  newPeople: 'invite',
  permissions: ['playback'],
  libraries: null,
  tested: true,
  live: true,
  fromEnv: false,
};

const CONFIG = {
  redirectUris: ['https://kroma.example/api/auth/sso/callback'],
  presets: PRESETS,
  methods: [
    { kind: 'password', id: 'password', enabled: true },
    { kind: 'passkey', id: 'passkey', enabled: true },
    HOME,
  ],
};

const PASSED: FlowResult = {
  status: 'tested',
  report: { subject: 'sub-lea', email: 'lea@id.test', groups: ['family'], admitted: true },
};

function account(permissions: string[]) {
  return User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });
}

function ListedPreview({ methods }: Readonly<SignInPreviewProps>) {
  return <>{methods.methods.map((method) => `[${method.label ?? method.kind}]`).join(' ')}</>;
}

interface Stage {
  answers?: Readonly<Record<string, unknown>>;
  permissions?: string[];
  width?: number;
  tested?: ProviderId[];
  answered?: () => Promise<FlowResult | null>;
  arrived?: TestOutcome;
}

function signIn({
  answers = {},
  permissions = ['settings.manage'],
  width = 1200,
  ...test
}: Stage = {}) {
  windowWidth(width);
  const heard: string[] = [];
  const client = answeringClient({ 'GET /admin/sign-in': CONFIG, ...answers }, heard);
  const testSignIn = (provider: ProviderId) => {
    test.tested?.push(provider);
    return test.answered?.() ?? Promise.resolve(PASSED);
  };
  inputHost.render(
    <ConsoleStage client={client} user={account(permissions)}>
      <KitProvider config={KEYBOARD}>
        <SignInScreen testSignIn={testSignIn} arrived={test.arrived} Preview={ListedPreview} />
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <ConsoleStage client={answeringClient({})}>{children}</ConsoleStage>
);

function recorder() {
  const sent: unknown[] = [];
  const answer = (body: unknown) => {
    sent.push(body);
    return {};
  };
  return { sent, answer };
}

function press(name: string | RegExp) {
  fireEvent.click(screen.getAllByRole('button', { name }).at(-1) ?? document.body);
}

describe('the sign-in page', () => {
  it('lists every way in, in the order the sign-in screen offers them', async () => {
    signIn();

    expect(await screen.findByText('Home')).toBeTruthy();
    const names = ['Password', 'Passkeys', 'Home'].map((name) => screen.getByText(name));
    expect(names.map((node) => node.compareDocumentPosition(names[2] ?? node))).toEqual([4, 4, 0]);
    expect(screen.getByText('Live')).toBeTruthy();
    expect(screen.getByText('id.example')).toBeTruthy();
  });

  it('tells an account that may not change it that it has no access, and asks nothing', () => {
    const heard = signIn({ permissions: ['playback'] });

    expect(screen.queryByText('Sign-in methods')).toBeNull();
    expect(heard).toEqual([]);
  });

  it('saves a method turned off, and keeps it off once the server answers', async () => {
    const save = recorder();
    signIn({ answers: { 'PUT /admin/sign-in': save.answer } });
    await screen.findByText('Home');

    fireEvent.click(screen.getByRole('switch', { name: 'Passkeys' }));
    press('Save');

    await screen.findByText('Saved');
    expect(save.sent).toEqual([
      {
        methods: [
          { kind: 'password', enabled: true },
          { kind: 'passkey', enabled: false },
          expect.objectContaining({ kind: 'oidc', id: 'p0', label: 'Home' }),
        ],
      },
    ]);
  });

  it('puts back what the server holds when the changes are cancelled', async () => {
    signIn();
    await screen.findByText('Home');
    fireEvent.click(screen.getByRole('switch', { name: 'Passkeys' }));

    press('Cancel');

    expect(screen.getByRole('switch', { name: 'Passkeys' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.queryByText('Unsaved changes')).toBeNull();
  });

  it('says so when the server refuses the changes, and keeps them', async () => {
    signIn({ answers: { 'PUT /admin/sign-in': Response.json({}, { status: 500 }) } });
    await screen.findByText('Home');
    fireEvent.click(screen.getByRole('switch', { name: 'Passkeys' }));

    press('Save');

    expect(await screen.findByText("Couldn't save")).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Passkeys' }).getAttribute('aria-checked')).toBe(
      'false',
    );
  });

  it('offers a method earlier once it is moved up', async () => {
    const save = recorder();
    signIn({ answers: { 'PUT /admin/sign-in': save.answer } });
    await screen.findByText('Home');

    press('Move Home up');
    press('Save');

    await screen.findByText('Saved');
    expect(save.sent).toEqual([
      {
        methods: [
          { kind: 'password', enabled: true },
          expect.objectContaining({ kind: 'oidc', id: 'p0' }),
          { kind: 'passkey', enabled: true },
        ],
      },
    ]);
  });

  it('drops a provider that is removed', async () => {
    signIn();
    await screen.findByText('Home');
    press('Home');

    press('Remove');

    await waitFor(() => expect(screen.queryByText('Home')).toBeNull());
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });

  it('opens a new provider after the last one', async () => {
    signIn();
    await screen.findByText('Home');

    press('Add a provider');

    expect(await screen.findByRole('dialog', { name: 'New provider' })).toBeTruthy();
    expect(screen.getByText('Not tested')).toBeTruthy();
    expect(screen.getByText('Save your changes to test')).toBeTruthy();
  });
});

describe("a provider's address", () => {
  it('is checked at the provider, which says where it found it', async () => {
    signIn({ answers: { 'POST /admin/sign-in/discover': { ok: true, issuer: HOME.issuer } } });
    await screen.findByText('Home');
    press('Home');

    press('Check');

    expect(await screen.findByText(`Provider found at ${HOME.issuer}`)).toBeTruthy();
  });

  it('says in words why the provider could not be read', async () => {
    signIn({
      answers: { 'POST /admin/sign-in/discover': { ok: false, reason: 'discovery.noKeys' } },
    });
    await screen.findByText('Home');
    press('Home');

    press('Check');

    expect(await screen.findByText("The provider's signing keys could not be read.")).toBeTruthy();
  });
});

describe("a provider's test sign-in", () => {
  it('runs through the shell, shows what the provider said and reads the provider again', async () => {
    const tested: ProviderId[] = [];
    const heard = signIn({ tested });
    await screen.findByText('Home');
    press('Home');

    press('Test sign-in');

    expect(await screen.findByText('It works. Signed in as lea@id.test')).toBeTruthy();
    expect(tested).toEqual([ProviderId.parse('p0')]);
    await waitFor(() =>
      expect(heard.filter((said) => said === 'GET /admin/sign-in')).toHaveLength(2),
    );
  });

  it('is not run for a provider the server has not saved yet', async () => {
    const tested: ProviderId[] = [];
    const testSignIn = async (provider: ProviderId) => {
      tested.push(provider);
      return PASSED;
    };
    const { result } = renderHook(
      () => useSignInDraft({ load: false, testSignIn, arrived: null }),
      { wrapper },
    );

    await act(() => result.current.test(emptyProvider('draft-0')));

    expect(tested).toEqual([]);
    expect(result.current).toMatchObject({ testing: null, outcome: null, status: 'idle' });
  });

  it('says so when the test could not be run', async () => {
    signIn({ answered: () => Promise.reject(new Error('blocked')) });
    await screen.findByText('Home');
    press('Home');

    press('Test sign-in');

    const form = within(screen.getByRole('dialog', { name: 'Home' }));
    expect(await form.findByText('The test sign-in failed')).toBeTruthy();
  });

  it('says nothing of a test that was left before its end', async () => {
    const heard = signIn({ answered: () => Promise.resolve(null) });
    await screen.findByText('Home');
    press('Home');

    press('Test sign-in');

    expect(await screen.findByRole('button', { name: 'Test sign-in' })).toBeTruthy();
    expect(heard.filter((said) => said === 'GET /admin/sign-in')).toHaveLength(1);
  });

  it('opens the provider the page came back to with the result of its test', async () => {
    signIn({ arrived: { provider: ProviderId.parse('p0'), result: PASSED } });

    expect(await screen.findByText('It works. Signed in as lea@id.test')).toBeTruthy();
    expect(screen.getByText('Groups received: family. This person would be let in.')).toBeTruthy();
  });
  it.each([
    [{ username: 'lea', name: 'Léa' }, 'lea'],
    [{ name: 'Léa' }, 'Léa'],
    [{}, 'sub-lea'],
  ])(
    'names the person a test signed in by the first name the provider sent',
    async (names, who) => {
      const report = { subject: 'sub-lea', groups: [], admitted: false, ...names };

      signIn({
        arrived: { provider: ProviderId.parse('p0'), result: { status: 'tested', report } },
      });

      expect(await screen.findByText(`It works. Signed in as ${who}`)).toBeTruthy();
      expect(
        screen.getByText(
          'The provider sent no groups. This person is in none of the required groups and would be refused.',
        ),
      ).toBeTruthy();
    },
  );

  it('says why a test that came back failed', async () => {
    const failed: FlowResult = { status: 'failed', reason: 'exchange.invalid_client' };

    signIn({ arrived: { provider: ProviderId.parse('p0'), result: failed } });

    expect(await screen.findByText('The test sign-in failed')).toBeTruthy();
    expect(
      screen.getByText('The provider refused the client ID or the client secret.'),
    ).toBeTruthy();
  });
});

async function saved(save: ReturnType<typeof recorder>) {
  press('Save');
  await screen.findByRole('button', { name: 'Saved' });
  return save.sent;
}

describe('what a provider gives the people it creates', () => {
  const CREATING = { ...HOME, newPeople: 'create', permissions: ['playback'], libraries: null };

  function creating() {
    const save = recorder();
    signIn({
      answers: {
        'GET /admin/sign-in': { ...CONFIG, methods: [CONFIG.methods[0], CREATING] },
        'GET /admin/libraries': { libraries: [] },
        'PUT /admin/sign-in': save.answer,
      },
    });
    return save;
  }

  it('adds a permission and takes one away', async () => {
    const save = creating();
    await screen.findByText('Home');
    press('Home');

    fireEvent.click(screen.getByRole('checkbox', { name: /Library/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Playback/ }));

    expect(await saved(save)).toEqual([
      {
        methods: [expect.anything(), expect.objectContaining({ permissions: ['library.manage'] })],
      },
    ]);
  });

  it('narrows the libraries from every one to the ones picked', async () => {
    const save = creating();
    await screen.findByText('Home');
    press('Home');

    fireEvent.click(screen.getByRole('switch', { name: 'All libraries' }));

    expect(await saved(save)).toEqual([
      { methods: [expect.anything(), expect.objectContaining({ libraries: [] })] },
    ]);
  });
});

describe('the preview', () => {
  it("draws the shell's sign-in with every method that is on, and names a provider not live yet", async () => {
    signIn({
      answers: {
        'GET /admin/sign-in': {
          ...CONFIG,
          methods: [...CONFIG.methods, { ...HOME, id: 'p1', label: 'Work', live: false }],
        },
      },
    });
    await screen.findByText('Home');

    press('Preview');

    expect(await screen.findByText('[password] [passkey] [Home] [Work]')).toBeTruthy();
    expect(
      screen.getByText('Not shown yet: Work. A provider appears after a test sign-in passes.'),
    ).toBeTruthy();
  });
});

describe('a provider on a phone', () => {
  it('leaves its switch to its form, so the name keeps the room of the row', async () => {
    signIn({ width: 390 });
    await screen.findByText('Home');
    const shown = { name: 'Show Home on the sign-in screen' };

    expect(screen.queryByRole('switch', shown)).toBeNull();
    press('Home');

    expect(screen.getByRole('switch', shown)).toBeTruthy();
  });
});

describe('who a provider lets in', () => {
  it('is asked with a select on a phone, where a row of three runs off the screen', async () => {
    signIn({ width: 390 });
    await screen.findByText('Home');

    press('Home');

    await screen.findByText('Who gets in');
    expect(screen.getByRole('combobox', { name: /^New people/ })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Ask me first' })).toBeNull();
  });

  it('is a row of three where there is room for it', async () => {
    signIn();
    await screen.findByText('Home');

    press('Home');

    await screen.findByText('Who gets in');
    expect(screen.getByRole('radio', { name: 'Ask me first' })).toBeTruthy();
  });
});
