import { site } from '@kromatv/site-meta';
import lockup from '#status/assets/lockup.svg';
import { Container } from '#status/components/container.component';
import { useLanguage } from '#status/lib/language.context';
import { languages } from '#status/lib/words';

export interface TopBarProps {
  onChoose: (lang: string) => void;
}

export function TopBar({ onChoose }: Readonly<TopBarProps>) {
  const { lang, t } = useLanguage();
  return (
    <Container className="relative z-10 flex h-18 items-center justify-between gap-6">
      <a href={site.url} className="rounded-sm">
        <img src={lockup} alt={site.name} className="h-6 w-auto" />
      </a>
      <select
        aria-label={t('language')}
        value={lang}
        onChange={(event) => onChoose(event.target.value)}
        className="h-10 cursor-pointer rounded-lg border border-border bg-surface-1 px-3 text-sm font-semibold text-text"
      >
        {languages.LOCALES.map(({ code, name }) => (
          <option key={code} value={code} lang={code}>
            {name}
          </option>
        ))}
      </select>
    </Container>
  );
}
