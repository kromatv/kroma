import phoneEn from '#site/assets/plus/phone-en.webp?url';
import phoneFr from '#site/assets/plus/phone-fr.webp?url';
import televisionEn from '#site/assets/plus/television-en.webp?url';
import televisionFr from '#site/assets/plus/television-fr.webp?url';
import { getLocale } from '#site/lib/i18n';

const SCREENS = {
  en: { television: televisionEn, phone: phoneEn },
  fr: { television: televisionFr, phone: phoneFr },
};

/** KROMA photographed on a television and on a phone, in French for a French reader. */
export const plusScreens = () => SCREENS[getLocale() === 'fr' ? 'fr' : 'en'];
