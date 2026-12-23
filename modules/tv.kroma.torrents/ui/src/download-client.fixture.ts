import { DownloadClientId, type DownloadClientView } from './schemas';

/** The engine the server runs itself, unless `over` says otherwise. */
export function aClient(over: Partial<DownloadClientView> = {}): DownloadClientView {
  return {
    id: DownloadClientId.parse('embedded'),
    kind: 'embedded',
    name: 'Moteur intégré du serveur',
    url: '',
    username: '',
    hasPassword: false,
    configuredSettings: [],
    folders: { remote: '', local: '' },
    protocols: ['torrent'],
    enabled: true,
    priority: 0,
    createdAt: 1,
    builtin: true,
    state: 'ready',
    startingForMs: null,
    ...over,
  };
}

/** A client on another machine, reached with a user name and no password. */
export function anExternalClient(over: Partial<DownloadClientView> = {}): DownloadClientView {
  return aClient({
    id: DownloadClientId.parse('qb'),
    kind: 'qbittorrent',
    name: 'NAS',
    url: 'https://nas:8080',
    username: 'kroma',
    builtin: false,
    state: 'unknown',
    ...over,
  });
}

/** What `GET /modules` lists for a server with one engine to add, whose clients
 *  hold a category beside their address. */
export const ONE_ENGINE = [
  {
    id: 'tv.kroma.qbittorrent',
    name: 'qBittorrent',
    enabled: true,
    contributes: [
      {
        point: 'tv.kroma.torrents/client',
        id: 'qbittorrent',
        label: 'qBittorrent',
        fields: [
          { key: 'url', label: 'field.url', type: 'string', required: true },
          { key: 'password', label: 'field.password', type: 'string', secret: true },
          { key: 'category', label: 'field.category', type: 'string' },
        ],
      },
    ],
  },
];
