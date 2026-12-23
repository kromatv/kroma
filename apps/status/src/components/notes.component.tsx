import { site } from '@kromatv/site-meta';
import { Container } from '#status/components/container.component';
import { useLanguage } from '#status/lib/language.context';

const { support } = site.email;

/** What a page like this leaves unsaid: what goes on without it, who writes it, and who to ask. */
export function Notes() {
  const { t } = useLanguage();
  const [before, after] = t('help_lead', { email: '\n' }).split('\n');
  const text = 'mt-3 text-pretty leading-relaxed text-muted';
  const title = 'text-xl font-bold tracking-tight';
  return (
    <footer className="mt-10 border-t border-border">
      <Container className="grid gap-x-16 gap-y-10 py-14 sm:py-20 lg:grid-cols-3">
        <div>
          <h2 className={title}>{t('home_title')}</h2>
          <p className={text}>{t('home_lead')}</p>
        </div>
        <div>
          <h2 className={title}>{t('how_title')}</h2>
          <p className={text}>{t('how_lead')}</p>
        </div>
        <div>
          <h2 className={title}>{t('help_title')}</h2>
          <p className={text}>
            {before}
            <a href={`mailto:${support}`} className="text-text underline underline-offset-4">
              {support}
            </a>
            {after}
          </p>
        </div>
      </Container>
    </footer>
  );
}
