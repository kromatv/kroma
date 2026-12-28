import { ClientIcon } from '#demo/components/client-icon.component';
import { Notice } from '#demo/components/notice.component';
import { CLIENTS } from '#demo/lib/place';
import type { Language } from '#demo/lib/words';

export interface DoorsProps {
  t: Language['t'];
}

/** The three parts of KROMA to begin with. Nothing starts before one is chosen. */
export function Doors({ t }: Readonly<DoorsProps>) {
  return (
    <Notice title={t('title')} lead={t('lead')}>
      <ul className="mt-8 flex w-full flex-col gap-3">
        {CLIENTS.map((client) => (
          <li key={client}>
            <a
              href={`/${client}`}
              className="flex min-h-20 items-center gap-4 rounded-2xl border border-border bg-surface px-5 py-4 text-start transition-colors duration-200 hover:border-border-strong hover:bg-surface-2"
            >
              <ClientIcon client={client} className="size-7 shrink-0 text-accent" />
              <span>
                <span className="block font-semibold text-lg">{t(client)}</span>
                <span className="block text-muted">{t(`${client}_hint`)}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-muted">{t('no_account')}</p>
    </Notice>
  );
}
