// Deliberately not read from the page's message catalogs: this copy is
// fitted to the 1200x630 crop. The base locale keeps the unsuffixed filename so
// links shared before the site was bilingual still resolve.
export const OG_CARDS = {
  en: {
    file: 'og.png',
    title: 'Your own films, on every screen you own',
    sub: 'A free, open source media server',
  },
  fr: {
    file: 'og.fr.png',
    title: 'Vos films à vous, sur tous vos écrans',
    sub: 'Un serveur multimédia gratuit et open source',
  },
} as const;

export type OgCardSpec = (typeof OG_CARDS)[keyof typeof OG_CARDS];
