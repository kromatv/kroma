import { Container } from '#status/components/container.component';
import { type Language, useLanguage } from '#status/lib/language.context';
import { LOOKS } from '#status/lib/look';
import { overall, type Picture } from '#status/lib/picture';

const SIDE = 720;

function leadOf({ t, say }: Language, picture: Picture): string {
  const time = say.time(picture.checkedAt);
  const down = picture.services.filter(({ state }) => state === 'down');
  if (down.length) {
    const names = say.names(down.map(({ id }) => t(`service_${id}_name`)));
    return t('down_lead', { time, names });
  }
  return overall(picture) === 'well' ? t('well_lead', { time }) : t('unknown_lead');
}

export interface TopProps {
  picture: Picture | null;
}

/** The answer to the one question a reader comes with. */
export function Top({ picture }: Readonly<TopProps>) {
  const language = useLanguage();
  const whole = picture ? overall(picture) : 'looking';
  const { kromie, beams } = LOOKS[whole];
  return (
    <header className="lit relative isolate -mt-18 pt-18">
      <Container className="flex min-h-[min(38rem,78vh)] flex-col-reverse items-center justify-end gap-4 pt-4 pb-14 text-center md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)] md:gap-8 md:pb-20 md:text-start">
        <div aria-live="polite">
          <h1 className="big-title">{language.t(`${whole}_title`)}</h1>
          <p className="mt-6 max-w-[34rem] text-pretty text-lg leading-relaxed text-text max-md:mx-auto sm:text-xl">
            {picture ? leadOf(language, picture) : language.t('looking_lead')}
          </p>
        </div>
        <div className="relative w-[min(66vw,24rem)] md:w-full">
          {picture && (
            <>
              <img key={beams} src={beams} alt="" className="beams" />
              <img src={kromie} alt="" width={SIDE} height={SIDE} className="h-auto w-full" />
            </>
          )}
        </div>
      </Container>
    </header>
  );
}
