import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { checkEndpoint, type Endpoint } from '../../endpoints.fixture';
import { recordingClient } from '../../kroma-client.fixture';
import { ModuleId } from './ids';

const TORRENTS = {
  id: 'tv.kroma.torrents',
  name: 'Téléchargements',
  enabled: true,
  contributes: [
    {
      point: 'acquisition',
      label: 'qBittorrent',
      fields: [{ key: 'url', label: 'URL', type: 'string' }],
    },
  ],
};

const NOTES = ModuleId.parse('com.example.notes');

const NOTES_FORM = {
  fields: [
    { key: 'limit', label: 'Notes per title', type: 'number', default: '10', min: 1, max: 50 },
    { key: 'apiKey', label: 'API key', type: 'string', default: null, secret: true },
  ],
  values: { limit: 10 },
  secrets: { apiKey: true },
};

describe('the module endpoints', () => {
  it.each<Endpoint>([
    { name: 'list', call: (c) => c.modules.list(), method: 'GET', path: '/modules' },
    {
      name: 'config',
      call: (c) => c.modules.config(NOTES),
      method: 'GET',
      path: '/admin/modules/com.example.notes/config',
    },
    {
      name: 'saveConfig',
      call: (c) => c.modules.saveConfig(NOTES, { limit: 25 }),
      method: 'PUT',
      path: '/admin/modules/com.example.notes/config',
      body: { limit: 25 },
    },
    {
      name: 'places',
      call: (c) => c.modules.places(),
      method: 'GET',
      path: '/admin/modules/places',
    },
    {
      name: 'arrangePlaces',
      call: (c) => c.modules.arrangePlaces({ 'home-row': { order: ['b'], hidden: [] } }),
      method: 'PUT',
      path: '/admin/modules/places',
      body: { places: { 'home-row': { order: ['b'], hidden: [] } } },
    },
  ])('$name', checkEndpoint);
});

describe("a module's settings form", () => {
  it('reads each field with its bounds, what it holds, and which secrets are set', async () => {
    const { client } = recordingClient(() => ({ json: NOTES_FORM }));

    const form = await client.modules.config(NOTES);

    expect(form.fields[0]).toMatchObject({ key: 'limit', type: 'number', min: 1, max: 50 });
    expect(form.fields[1]?.default).toBeUndefined();
    expect(form.values).toEqual({ limit: 10 });
    expect(form.secrets).toEqual({ apiKey: true });
  });

  it('rejects a value that is not one a setting can hold', async () => {
    const { client } = recordingClient(() => ({
      json: { ...NOTES_FORM, values: { limit: { nested: true } } },
    }));

    await expect(client.modules.config(NOTES)).rejects.toThrow();
  });
});

describe('the arrangement of each place', () => {
  it('reads a place that lists no order or nothing hidden as keeping every module', async () => {
    const { client } = recordingClient(() => ({
      json: { places: { 'home-row': { hidden: ['tv.kroma.picks'] } } },
    }));

    const { places } = await client.modules.places();

    expect(places['home-row']).toEqual({ order: [], hidden: ['tv.kroma.picks'] });
  });
});

describe("a module's own admin API", () => {
  const torrents = ModuleId.parse('tv.kroma.torrents');
  const Clients = z.array(z.object({ id: z.string() }));

  it("mounts every verb under the module's encoded id", async () => {
    const { client, calls } = recordingClient(() => ({ json: [] }));
    const api = client.modules.api(torrents);

    await api.get('/clients', Clients);
    await api.post('/clients', { url: 'http://qb' });
    await api.post('/clients', { url: 'http://qb' }, Clients);
    await api.put('/clients/1', { url: 'http://qb' });
    await api.put('/clients/1', { url: 'http://qb' }, Clients);
    await api.delete('/clients/1');
    await api.delete('/clients/1', Clients);
    await api.upload('/torrent', new Blob(['d8']), Clients);

    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'GET /admin/m/tv.kroma.torrents/clients',
      'POST /admin/m/tv.kroma.torrents/clients',
      'POST /admin/m/tv.kroma.torrents/clients',
      'PUT /admin/m/tv.kroma.torrents/clients/1',
      'PUT /admin/m/tv.kroma.torrents/clients/1',
      'DELETE /admin/m/tv.kroma.torrents/clients/1',
      'DELETE /admin/m/tv.kroma.torrents/clients/1',
      'POST /admin/m/tv.kroma.torrents/torrent',
    ]);
  });

  it('reaches the same routes at the mount any signed-in account reaches', async () => {
    const { client, calls } = recordingClient(() => ({ json: [] }));
    const api = client.modules.api(torrents, 'account');

    await api.get('/clients', Clients);
    await api.delete('/clients/1');

    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'GET /module/tv.kroma.torrents/clients',
      'DELETE /module/tv.kroma.torrents/clients/1',
    ]);
  });

  it('parses what a module answers with the schema the module passed in', async () => {
    const { client } = recordingClient(() => ({ json: [{ id: 'qb' }] }));
    const api = client.modules.api(torrents);

    await expect(api.get('/clients', Clients)).resolves.toEqual([{ id: 'qb' }]);
    await expect(api.get('/clients', z.array(z.object({ id: z.number() })))).rejects.toThrow();
  });
});

describe('the module list', () => {
  it('reads a module with its contributions and add-form fields', async () => {
    const { client } = recordingClient(() => ({ json: [TORRENTS] }));

    const modules = await client.modules.list();

    expect(modules[0]?.id).toBe('tv.kroma.torrents');
    expect(modules[0]?.contributes?.[0]?.fields?.[0]?.key).toBe('url');
  });

  it('renders a field kind this build does not know as a text field', async () => {
    const odd = {
      ...TORRENTS,
      contributes: [{ point: 'acquisition', fields: [{ key: 'k', label: 'K', type: 'colour' }] }],
    };
    const { client } = recordingClient(() => ({ json: [odd] }));

    const modules = await client.modules.list();

    expect(modules[0]?.contributes?.[0]?.fields?.[0]?.type).toBe('string');
  });

  it('drops a module whose manifest the schema rejects and keeps the rest', async () => {
    const { client } = recordingClient(() => ({ json: [{ id: 42 }, TORRENTS] }));

    const modules = await client.modules.list();

    expect(modules).toHaveLength(1);
    expect(modules[0]?.id).toBe('tv.kroma.torrents');
  });

  it("reads a module's frontend: the revision its files are served under and what its entry reads", async () => {
    const frontend = { revision: '3f2a9c1d8e7b6a50', shared: { react: ['lazy'] } };
    const { client } = recordingClient(() => ({ json: [{ ...TORRENTS, frontend }] }));

    const modules = await client.modules.list();

    expect(modules[0]?.frontend).toEqual(frontend);
  });

  it('reads whether the frontend carries a native script, and its absence as none', async () => {
    const native = { revision: '3f2a9c1d8e7b6a50', native: true };
    const web = { revision: '0a1b2c3d4e5f6a7b' };
    const { client } = recordingClient(() => ({
      json: [
        { ...TORRENTS, frontend: native },
        { ...TORRENTS, id: 'tv.kroma.lights', frontend: web },
      ],
    }));

    const modules = await client.modules.list();

    expect(modules[0]?.frontend?.native).toBe(true);
    expect(modules[1]?.frontend?.native).toBeUndefined();
  });

  it('keeps the frontend of a module whose native flag it cannot read, without the flag', async () => {
    const frontend = { revision: '3f2a9c1d8e7b6a50', native: 'yes' };
    const { client } = recordingClient(() => ({ json: [{ ...TORRENTS, frontend }] }));

    const modules = await client.modules.list();

    expect(modules[0]?.frontend).toEqual({ revision: '3f2a9c1d8e7b6a50' });
  });

  it('keeps a module whose frontend block it cannot read, as one without a frontend', async () => {
    const frontend = { revision: '../../etc', shared: { react: 'everything' } };
    const { client } = recordingClient(() => ({ json: [{ ...TORRENTS, frontend }] }));

    const modules = await client.modules.list();

    expect(modules).toHaveLength(1);
    expect(modules[0]?.frontend).toBeUndefined();
  });

  it('reads the entry kroma dev serves the module from', async () => {
    const devEntry = 'http://127.0.0.1:5199/src/module.tsx';
    const { client } = recordingClient(() => ({ json: [{ ...TORRENTS, devEntry }] }));

    const modules = await client.modules.list();

    expect(modules[0]?.devEntry).toBe(devEntry);
  });

  it('keeps a module whose dev entry is not a web address, without the entry', async () => {
    const devEntry = 'javascript:alert(1)';
    const { client } = recordingClient(() => ({ json: [{ ...TORRENTS, devEntry }] }));

    const modules = await client.modules.list();

    expect(modules).toHaveLength(1);
    expect(modules[0]?.devEntry).toBeUndefined();
  });

  it('reads where the admin moved or hid a module, and drops what it cannot read', async () => {
    const places = { 'home-row': { rank: 1 }, 'title.actions': { hidden: true, rank: -2 } };
    const { client } = recordingClient(() => ({ json: [{ ...TORRENTS, places }] }));

    const modules = await client.modules.list();

    expect(modules[0]?.places).toEqual({
      'home-row': { rank: 1 },
      'title.actions': { hidden: true, rank: undefined },
    });
  });

  it('keeps a module whose places it cannot read, as one the admin did not move', async () => {
    const { client } = recordingClient(() => ({ json: [{ ...TORRENTS, places: ['home-row'] }] }));

    const modules = await client.modules.list();

    expect(modules[0]?.places).toBeUndefined();
  });

  it('rejects a body that is not a list at all', async () => {
    const { client } = recordingClient(() => ({ json: { modules: [] } }));

    await expect(client.modules.list()).rejects.toThrow();
  });
});
