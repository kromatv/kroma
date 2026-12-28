import { site } from '@kromatv/site-meta';
import { IconDownload, IconRefresh } from '@tabler/icons-react';
import lockup from '#demo/assets/lockup.svg';
import { ClientTabs, type ClientTabsProps } from '#demo/components/client-tabs.component';

const ACTION =
  'flex min-h-9 min-w-9 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-sm text-muted transition-colors duration-200 hover:text-text';
const LABEL = 'sr-only lg:not-sr-only';
const ICON = { 'aria-hidden': true, stroke: 1.75, className: 'size-4.5' };

export interface BarProps extends ClientTabsProps {
  onAgain: () => void;
}

/** The demo's own bar, above the app it shows: which app that is, and the way to the others. */
export function Bar({ onAgain, ...tabs }: Readonly<BarProps>) {
  const { t } = tabs;
  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-border border-b px-3">
      <a href="/" className="hidden flex-1 rounded-sm sm:block">
        <img src={lockup} alt={site.name} className="h-5 w-auto" />
      </a>
      <ClientTabs {...tabs} />
      <div className="flex flex-1 justify-end gap-1">
        <button type="button" onClick={onAgain} title={t('start_again')} className={ACTION}>
          <IconRefresh {...ICON} />
          <span className={LABEL}>{t('start_again')}</span>
        </button>
        <a href={site.links.download} title={t('get_kroma')} className={ACTION}>
          <IconDownload {...ICON} />
          <span className={LABEL}>{t('get_kroma')}</span>
        </a>
      </div>
    </header>
  );
}
