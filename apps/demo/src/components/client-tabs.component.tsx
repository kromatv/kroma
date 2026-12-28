import type { MouseEvent } from 'react';
import { ClientIcon } from '#demo/components/client-icon.component';
import type { Client } from '#demo/lib/place';
import type { Language } from '#demo/lib/words';

const TAB =
  'flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-medium text-sm transition-colors duration-200 sm:px-4';
const CURRENT = `${TAB} bg-surface-3 text-text`;
const OTHER = `${TAB} text-muted hover:text-text`;

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

export interface ClientTabsProps {
  client: Client;
  offered: readonly Client[];
  t: Language['t'];
  onChoose: (client: Client) => void;
}

/** The apps of the demo side by side. Each is a link, so it opens in another tab as well. */
export function ClientTabs({ client, offered, t, onChoose }: Readonly<ClientTabsProps>) {
  const choose = (chosen: Client) => (event: MouseEvent) => {
    if (isPlainClick(event)) {
      event.preventDefault();
      onChoose(chosen);
    }
  };
  return (
    <nav aria-label={t('clients')} className="flex gap-1 rounded-xl bg-surface p-1">
      {offered.map((one) => (
        <a
          key={one}
          href={`/${one}`}
          aria-current={one === client ? 'page' : undefined}
          onClick={choose(one)}
          className={one === client ? CURRENT : OTHER}
        >
          <ClientIcon client={one} className="size-4.5" />
          {t(one)}
        </a>
      ))}
    </nav>
  );
}
