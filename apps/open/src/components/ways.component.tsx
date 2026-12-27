import { site } from '@kromatv/site-meta';
import { appAddress, deviceOf } from '#open/lib/app-address';
import type { Language } from '#open/lib/words';

const BUTTON =
  'flex min-h-13 w-full cursor-pointer items-center justify-center rounded-xl px-6 py-2 font-semibold transition-colors duration-200';
const PRIMARY = `${BUTTON} bg-accent text-accent-ink hover:bg-accent-hover`;
const OUTLINE = `${BUTTON} border border-border-strong text-text hover:border-text`;
const QUIET = `${BUTTON} text-muted hover:text-text`;

export interface WaysProps {
  page: URL;
  t: Language['t'];
  onGoOn: () => void;
}

/** Every way to the server's page from this device: the app first on a phone, the browser alone on a computer. */
export function Ways({ page, t, onGoOn }: Readonly<WaysProps>) {
  const device = deviceOf(navigator);
  if (device === 'computer') {
    return (
      <button type="button" className={PRIMARY} onClick={onGoOn}>
        {t('go_on')}
      </button>
    );
  }
  return (
    <>
      <a href={appAddress(page, device)} className={PRIMARY}>
        {t('open_app')}
      </a>
      <a href={site.links.download} className={OUTLINE}>
        {t('get_app')}
      </a>
      <p className="text-sm text-muted">{t('get_app_hint')}</p>
      <button type="button" className={QUIET} onClick={onGoOn}>
        {t('in_browser')}
      </button>
    </>
  );
}
