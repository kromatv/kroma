import type { IndexerDefinitionDetailView, IndexerView } from './api.gen';

export const DEFINITION: IndexerDefinitionDetailView = {
  id: 'yts',
  name: 'YTS',
  kind: 'public',
  description: 'Movies',
  links: ['https://yts.example/'],
  settings: [
    { name: 'about', kind: 'info', label: 'About', options: [] },
    { name: 'username', kind: 'text', label: 'Username', options: [] },
    { name: 'apikey', kind: 'password', label: 'Passkey', options: [] },
    { name: 'freeleech', kind: 'checkbox', label: 'Freeleech only', options: [] },
    {
      name: 'sort',
      kind: 'select',
      label: 'Sort by',
      default: 'seeders',
      options: [
        { label: 'Seeders', value: 'seeders' },
        { label: 'Size', value: 'size' },
      ],
    },
  ],
};

export const BUILTIN_INDEXER: IndexerView = {
  id: 'ix1',
  kind: 'builtin',
  definitionId: 'yts',
  name: 'YTS',
  url: 'https://yts.mirror/',
  enabled: true,
  priority: 3,
  categories: [2000, 5070],
  hasApiKey: false,
  configuredSettings: ['apikey'],
  createdAt: 0,
};

export const TORZNAB_INDEXER: IndexerView = {
  id: 'ix2',
  kind: 'torznab',
  name: 'Jackett',
  url: 'https://jackett.lan/api',
  enabled: true,
  priority: 0,
  categories: [2000],
  hasApiKey: true,
  configuredSettings: [],
  createdAt: 0,
};
