import { type ShareCard, shareCardPath, shareCards } from '@kromatv/site-meta';

type Words = readonly [title: string, sub?: string];

interface CardWords {
  /** Where the words stand on the picture. */
  place: 'left' | 'top';
  en: Words;
  fr: Words;
}

const CARDS: Record<ShareCard, CardWords> = {
  home: {
    place: 'top',
    en: ['Your films. Every screen.', 'A free, open source media server'],
    fr: ['Vos films. Tous vos écrans.', 'Un serveur multimédia gratuit et open source'],
  },
  download: {
    place: 'left',
    en: ['Get KROMA', 'For your phone, your TV, your computer and your server'],
    fr: ['Installez KROMA', 'Sur votre téléphone, votre TV, votre ordinateur et votre serveur'],
  },
  plus: {
    place: 'left',
    en: ['Your films, wherever you are', 'KROMA+'],
    fr: ['Vos films, où que vous soyez', 'KROMA+'],
  },
  modules: {
    place: 'left',
    en: ['Add only what you need', 'Modules for KROMA'],
    fr: ["N'ajoutez que ce qui vous sert", 'Les modules de KROMA'],
  },
  sponsor: {
    place: 'left',
    en: ['Help keep KROMA free', 'Sponsor KROMA'],
    fr: ['Aidez KROMA à rester gratuit', 'Soutenir KROMA'],
  },
  docs: {
    place: 'left',
    en: ['Set up your server', 'Step by step'],
    fr: ['Installez votre serveur', 'Pas à pas'],
  },
  blog: { place: 'left', en: ['The KROMA blog'], fr: ['Le blog de KROMA'] },
  stats: {
    place: 'left',
    en: ['KROMA around the world', 'Public figures, for everyone'],
    fr: ['KROMA dans le monde', 'Des chiffres publics, pour tous'],
  },
  support: {
    place: 'left',
    en: ['Something not working?', 'KROMA support'],
    fr: ['Un problème ?', "L'aide de KROMA"],
  },
  android: {
    place: 'left',
    en: ['KROMA on Android', 'Join the beta'],
    fr: ['KROMA sur Android', 'Rejoignez la bêta'],
  },
  status: {
    place: 'left',
    en: ['How every service is doing', 'status.kroma.tv'],
    fr: ["L'état de chaque service", 'status.kroma.tv'],
  },
  kit: {
    place: 'left',
    en: ['The pieces KROMA is made of', 'Every component, live'],
    fr: ['Les pièces qui font KROMA', 'Chaque composant, en direct'],
  },
  lingua: {
    place: 'left',
    en: ['Help translate KROMA', 'From your browser'],
    fr: ['Aidez à traduire KROMA', 'Depuis votre navigateur'],
  },
  synology: {
    place: 'top',
    en: ['KROMA for your Synology', 'From Package Center'],
    fr: ['KROMA pour votre Synology', 'Depuis le Centre de paquets'],
  },
  demo: { place: 'top', en: ['Try it, right here'], fr: ['Essayez, ici même'] },
};

/** One picture a shared link shows: where it is served, its scene and its words. */
export interface ShareCardFile {
  file: string;
  scene: ShareCard;
  place: CardWords['place'];
  title: string;
  sub?: string;
}

function drawnIn(scene: ShareCard, lang: 'en' | 'fr'): ShareCardFile {
  const [title, sub] = CARDS[scene][lang];
  return {
    file: shareCardPath(scene, lang).slice(1),
    scene,
    place: CARDS[scene].place,
    title,
    sub,
  };
}

/** Every card, in both languages it is drawn in. */
export const SHARE_CARDS: readonly ShareCardFile[] = shareCards.flatMap((scene) => [
  drawnIn(scene, 'en'),
  drawnIn(scene, 'fr'),
]);
