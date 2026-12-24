// @vitest-environment jsdom

import type { EngineField } from '@kromatv/client/modules';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AddEngineHost, useAddEngine } from './add-engine';
import type { AddEngineOptions } from './add-engine-dialog.component';
import type { EngineChoice } from './engines.hook';

const { clearPressGuard, renderHook } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

const field = (over: Partial<EngineField> & { key: string }): EngineField => ({
  label: 'field.url',
  type: 'string',
  ...over,
});

const engine = (id: string, fields: EngineField[] = []): EngineChoice => ({
  point: 'tv.kroma.torrents/client',
  id,
  label: id,
  fields,
});

function EngineHost({ children }: { children: ReactNode }) {
  return (
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <I18nProvider locale="en">
        <AddEngineHost>{children}</AddEngineHost>
      </I18nProvider>
    </KitProvider>
  );
}

function open(
  options: AddEngineOptions,
  ready?: (ask: ReturnType<typeof useAddEngine>) => void,
): Promise<boolean> {
  const root = renderHook(useAddEngine, {
    wrapper: EngineHost,
  });
  ready?.(root.result.current);
  let answer!: Promise<boolean>;
  act(() => {
    answer = root.result.current(options);
  });
  clearPressGuard();
  return answer;
}

const entry = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const fill = (name: string, value: string) => fireEvent.change(entry(name), { target: { value } });

// The panel re-arms the press guard on every render, so a press that follows a
// keystroke has to clear it first.
function click(el: HTMLElement) {
  clearPressGuard();
  fireEvent.click(el);
}

const save = () => click(screen.getByLabelText('Save'));

describe('addEngine', () => {
  it('answers no when there is no host mounted to draw it', async () => {
    await expect(
      renderHook(useAddEngine).result.current({
        engines: [engine('transmission')],
        title: 'Add',
        onSubmit: vi.fn(),
      }),
    ).resolves.toBe(false);
  });

  it('hands back the engine, the name and every field that was filled in', async () => {
    const onSubmit = vi.fn(async () => {});
    const answer = open({
      title: 'Add a download client',
      engines: [
        engine('transmission', [
          field({ key: 'url', required: true }),
          field({ key: 'password', label: 'field.password', secret: true }),
        ]),
      ],
      onSubmit,
    });

    fill('Name', 'Salon');
    fill('URL', 'http://nas:9091');
    fill('Password', 'hunter2');
    save();

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith('transmission', {
        name: 'Salon',
        url: 'http://nas:9091',
        password: 'hunter2',
      }),
    );
    await expect(answer).resolves.toBe(true);
  });

  it('holds Save until the name and every required field are there', () => {
    void open({
      title: 'Add a download client',
      engines: [engine('transmission', [field({ key: 'url', required: true })])],
      onSubmit: vi.fn(),
    });

    expect(screen.getByLabelText('Save').getAttribute('aria-disabled')).toBe('true');
    fill('Name', 'Salon');
    expect(screen.getByLabelText('Save').getAttribute('aria-disabled')).toBe('true');
    fill('URL', 'http://nas:9091');
    expect(screen.getByLabelText('Save').getAttribute('aria-disabled')).toBeNull();
  });

  it('submits a select field as the option that was picked', async () => {
    const onSubmit = vi.fn(async () => {});
    void open({
      title: 'Add an indexer',
      engines: [
        engine('cardigann', [
          field({
            key: 'category',
            label: 'field.categories',
            type: 'select',
            options: ['movies', 'tv'],
          }),
        ]),
      ],
      onSubmit,
    });

    click(screen.getByRole('combobox'));
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(['movies', 'tv']);
    click(screen.getByRole('option', { name: 'tv' }));

    fill('Name', 'Nyaa');
    save();
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith('cardigann', { name: 'Nyaa', category: 'tv' }),
    );
  });

  // Fields typed for one engine must not ride along in the other's submit, and
  // switching back must not lose what was typed.
  it('keeps each engine’s draft to itself', async () => {
    const onSubmit = vi.fn(async () => {});
    void open({
      title: 'Add a download client',
      engines: [
        engine('transmission', [field({ key: 'url' })]),
        engine('qbittorrent', [field({ key: 'url' })]),
      ],
      onSubmit,
    });

    fill('Name', 'Salon');
    fill('URL', 'http://transmission:9091');
    click(screen.getByRole('radio', { name: 'qbittorrent' }));
    expect(entry('URL').value).toBe('');
    fill('URL', 'http://qbit:8080');

    click(screen.getByRole('radio', { name: 'transmission' }));
    expect(entry('URL').value).toBe('http://transmission:9091');

    click(screen.getByRole('radio', { name: 'qbittorrent' }));
    save();
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith('qbittorrent', {
        name: 'Salon',
        url: 'http://qbit:8080',
      }),
    );
  });

  it('says why the server refused, and leaves the panel open', async () => {
    void open({
      title: 'Add a download client',
      engines: [engine('transmission')],
      onSubmit: vi.fn(async () => {
        throw new Error('unreachable');
      }),
    });

    fill('Name', 'Salon');
    save();

    expect(await screen.findByText('Action failed')).toBeTruthy();
    expect(screen.getByText('Add a download client')).toBeTruthy();
  });

  it('answers no when the panel is dismissed', async () => {
    const answer = open({
      title: 'Add a download client',
      engines: [engine('transmission')],
      onSubmit: vi.fn(),
    });

    click(screen.getByLabelText('Cancel'));
    await expect(answer).resolves.toBe(false);
  });

  it('answers no when the panel is closed on Back', async () => {
    const answer = open({
      title: 'Add a download client',
      engines: [engine('transmission')],
      onSubmit: vi.fn(),
    });

    fireEvent.keyDown(window, { key: 'Escape' });
    await expect(answer).resolves.toBe(false);
  });

  it('draws one ask at a time, in the order they arrived', async () => {
    let addEngine!: ReturnType<typeof useAddEngine>;
    const first = open(
      {
        title: 'Add a download client',
        engines: [engine('transmission')],
        onSubmit: vi.fn(),
      },
      (ask) => {
        addEngine = ask;
      },
    );
    let second!: Promise<boolean>;
    act(() => {
      second = addEngine({
        title: 'Add an indexer',
        engines: [engine('cardigann')],
        onSubmit: vi.fn(),
      });
    });
    expect(screen.queryByText('Add an indexer')).toBeNull();

    click(screen.getByLabelText('Cancel'));
    await expect(first).resolves.toBe(false);
    expect(screen.getByText('Add an indexer')).toBeTruthy();

    click(screen.getByLabelText('Cancel'));
    await expect(second).resolves.toBe(false);
  });
});

describe('admin-owned engine queues', () => {
  it('keeps a live host usable after another root unmounts', async () => {
    const a = renderHook(useAddEngine, { wrapper: EngineHost });
    const b = renderHook(useAddEngine, { wrapper: EngineHost });
    a.unmount();
    let answer!: Promise<boolean>;
    act(() => {
      answer = b.result.current({
        title: 'Second root',
        engines: [engine('transmission')],
        onSubmit: vi.fn(),
      });
    });
    expect(screen.getByText('Second root')).toBeTruthy();
    click(screen.getByLabelText('Cancel'));
    await expect(answer).resolves.toBe(false);
  });

  it('cancels a pending request when its owning host unmounts', async () => {
    const root = renderHook(useAddEngine, { wrapper: EngineHost });
    let answer!: Promise<boolean>;
    act(() => {
      answer = root.result.current({
        title: 'Leaving',
        engines: [engine('transmission')],
        onSubmit: vi.fn(),
      });
    });
    root.unmount();
    await expect(answer).resolves.toBe(false);
  });
});
