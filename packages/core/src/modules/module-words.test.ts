import { expect, it } from 'vitest';
import { moduleNews, moduleWords } from './module-words';

const remote = {
  name: 'Remote access',
  description: 'Public HTTPS access to this server',
  tagline: 'Watch away from home.',
  translations: {
    fr: { name: 'Accès à distance', tagline: 'Regardez loin de chez vous.' },
    'pt-BR': { name: 'Acesso remoto' },
  },
};

it('reads a module in the language asked for', () => {
  expect(moduleWords(remote, 'fr')).toEqual({
    name: 'Accès à distance',
    description: 'Public HTTPS access to this server',
    tagline: 'Regardez loin de chez vous.',
  });
});

it('reads a regional language from the language it belongs to', () => {
  expect(moduleWords(remote, 'fr-CH').name).toBe('Accès à distance');
  expect(moduleWords(remote, 'pt-BR').name).toBe('Acesso remoto');
});

it('reads a module that does not speak the language in English', () => {
  expect(moduleWords(remote, 'de')).toEqual({
    name: 'Remote access',
    description: 'Public HTTPS access to this server',
    tagline: 'Watch away from home.',
  });
});

it('reads a module that gives no sentence and no translation in its own English words', () => {
  const plain = { name: 'Trailers', description: null };

  expect(moduleWords(plain, 'fr')).toEqual({ name: 'Trailers', description: '', tagline: null });
});

it('tells what changed in the language asked for, the newest first', () => {
  const news = { '2026-12-06': 'Uses less memory.', '2026-12-26': 'Opens at once.' };
  const translations = { fr: { news: { '2026-12-26': "S'ouvre aussitôt." } } };

  expect(moduleNews({ news, translations }, 'fr')).toEqual([
    { date: '2026-12-26', text: "S'ouvre aussitôt." },
    { date: '2026-12-06', text: 'Uses less memory.' },
  ]);
  expect(moduleNews({}, 'fr')).toEqual([]);
});
