import type { Service } from '@kromatv/status-watch/services';
import { useMemo } from 'react';
import { Band } from '#status/components/band.component';
import { Notes } from '#status/components/notes.component';
import { OutageList } from '#status/components/outage-list.component';
import { ServiceRow } from '#status/components/service-row.component';
import { Top } from '#status/components/top.component';
import { TopBar } from '#status/components/top-bar.component';
import { LanguageContext, languageOf } from '#status/lib/language.context';
import type { Picture } from '#status/lib/picture';
import { useLang } from '#status/lib/use-lang.hook';
import { usePicture } from '#status/lib/use-picture.hook';

const PLANS: readonly Service['plan'][] = ['free', 'plus'];

const rows = ({ services, now }: Picture, plan: Service['plan']) =>
  services
    .filter((service) => service.plan === plan)
    .map((service) => <ServiceRow key={service.id} service={service} now={now} />);

export function App() {
  const [lang, choose] = useLang();
  const language = useMemo(() => languageOf(lang), [lang]);
  const picture = usePicture();
  const known = picture?.checkedAt ? picture : null;
  return (
    <LanguageContext value={language}>
      <TopBar onChoose={choose} />
      <main>
        <Top picture={picture} />
        {known &&
          PLANS.map((plan) => (
            <Band key={plan} title={language.t(`${plan}_title`)} lead={language.t(`${plan}_lead`)}>
              <ul>{rows(known, plan)}</ul>
            </Band>
          ))}
        {known && <OutageList picture={known} />}
      </main>
      <Notes />
    </LanguageContext>
  );
}
