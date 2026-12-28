import { UserId } from '@kromatv/client/accounts';
import type { FlagAudience, FlagStage } from '@kromatv/client/flags';
import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { FeaturesScreen } from './feature-flags.component';

const ANA = { id: UserId.parse('u-ana'), username: 'Ana', hasPin: false };
const BEN = { id: UserId.parse('u-ben'), username: 'Ben', hasPin: false };
const host = createInputTestHost();

const flag = (key: string, stage: FlagStage, audience: FlagAudience) => ({
  key,
  stage,
  name: key === 'watchTogether' ? 'Watch together' : 'Preview clips',
  hint: `What ${key} does.`,
  audience,
});

const ROOMS = flag('watchTogether', 'released', { to: 'everyone' });

function page(flags: unknown[], permissions: string[] = ['settings.manage']) {
  const sent: unknown[] = [];
  const list = { flags, people: [ANA, BEN] };
  const client = answeringClient({
    'GET /admin/flags': () => list,
    'PUT /admin/flags/watchTogether': (audience: unknown) => {
      sent.push(audience);
      list.flags = [{ ...ROOMS, audience }];
      return new Response(null, { status: 204 });
    },
    'PUT /admin/flags/previewClips': () =>
      Response.json({ error: 'The disk is full' }, { status: 500 }),
  });
  const user = { id: UserId.parse('u-max'), username: 'Max', permissions };
  host.render(
    <ConsoleStage client={client} user={{ ...user, email: '', createdAt: '', hasPin: false }}>
      <FeaturesScreen />
    </ConsoleStage>,
  );
  return { sent };
}

const menu = (name: string) => screen.findByRole('combobox', { name: new RegExp(name) });

async function pick(feature: string, entry: string) {
  fireEvent.click(await menu(feature));
  fireEvent.click(await screen.findByRole('option', { name: entry }));
}

describe('the features of a server', () => {
  it('each say what they do and who has them', async () => {
    page([ROOMS]);

    expect((await menu('Watch together')).textContent).toContain('Everyone');
    expect(screen.getByText('What watchTogether does.')).toBeTruthy();
    expect(screen.queryByText('Beta')).toBeNull();
  });

  it('stand apart while they are being tried', async () => {
    page([ROOMS, flag('previewClips', 'beta', { to: 'nobody' })]);

    expect((await menu('Preview clips')).textContent).toContain('Off');
    expect(screen.getByText('Beta')).toBeTruthy();
    expect(screen.getByText(/These features are not finished/)).toBeTruthy();
  });

  it('go off for everybody with one choice', async () => {
    const { sent } = page([ROOMS]);

    await pick('Watch together', 'Off');

    await waitFor(async () => expect((await menu('Watch together')).textContent).toContain('Off'));
    expect(sent).toEqual([{ to: 'nobody' }]);
  });

  it('go to the people chosen by name, and to nobody else', async () => {
    const { sent } = page([ROOMS]);

    await pick('Watch together', 'Choose people…');
    const dialog = await screen.findByRole('dialog');
    const save = within(dialog).getByRole('button', { name: 'Save' });
    const closed = save.getAttribute('aria-disabled');
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Ben/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(sent).toEqual([{ to: 'accounts', accounts: [BEN.id] }]));
    expect(closed).toBe('true');
    expect((await menu('Watch together')).textContent).toContain('1 person');
  });

  it('open the people again on those who have it, and keep them on Cancel', async () => {
    const { sent } = page([
      flag('watchTogether', 'released', {
        to: 'accounts',
        accounts: [ANA.id, UserId.parse('u-gone')],
      }),
    ]);

    await pick('Watch together', 'Choose people…');
    const dialog = await screen.findByRole('dialog');
    const ana = within(dialog).getByRole('checkbox', { name: /Ana/ });
    const checked = ana.getAttribute('aria-checked');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(checked).toBe('true');
    expect(sent).toEqual([]);
  });

  it('say why a choice was refused', async () => {
    page([flag('previewClips', 'beta', { to: 'nobody' })]);

    await pick('Preview clips', 'Everyone');

    expect(await screen.findByText('The disk is full')).toBeTruthy();
  });

  it('are not shown to an account that cannot run the settings', () => {
    page([ROOMS], ['requests.manage']);

    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
