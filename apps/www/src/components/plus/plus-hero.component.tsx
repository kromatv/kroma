import { IconArrowBackUp, IconHeart, IconLock } from '@tabler/icons-react';
import { Button } from '#site/components/button.component';
import { Container } from '#site/components/container.component';
import { PlusLockup } from '#site/components/plus/plus-lockup.component';
import { PlusScene } from '#site/components/plus/plus-scene.component';
import { SpectrumHeading } from '#site/components/plus/spectrum-heading.component';
import { m } from '#site/paraglide/messages';

const TRUST = [
  { id: 'sealed', Icon: IconLock, text: m.plus_trust_sealed },
  { id: 'refund', Icon: IconArrowBackUp, text: m.plus_trust_refund },
  { id: 'free', Icon: IconHeart, text: m.plus_trust_free },
];

function Trust() {
  return (
    <ul className="mt-9 flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-sm text-muted">
      {TRUST.map(({ id, Icon, text }) => (
        <li key={id} className="flex items-center gap-2">
          <Icon size={17} stroke={1.9} aria-hidden className="text-accent-text" />
          {text()}
        </li>
      ))}
    </ul>
  );
}

export interface PlusHeroProps {
  plansId: string;
  stepsId: string;
}

export function PlusHero({ plansId, stepsId }: Readonly<PlusHeroProps>) {
  return (
    <section className="relative overflow-hidden">
      <Container>
        <div className="relative z-10 flex flex-col items-center pb-24 pt-16 text-center sm:pt-24 lg:pb-36">
          <PlusLockup className="h-8 sm:h-10" />
          <h1 className="mt-8 max-w-4xl text-balance font-display text-[2.9rem] font-extrabold leading-[0.98] text-text sm:text-7xl lg:text-[5.5rem]">
            <SpectrumHeading text={m.plus_title()} />
          </h1>
          <p className="mt-7 max-w-2xl text-pretty text-lg leading-relaxed text-muted sm:text-xl">
            {m.plus_intro()}
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Button href={`#${plansId}`} size="lg">
              {m.plus_action()}
            </Button>
            <Button href={`#${stepsId}`} variant="outline" size="lg">
              {m.plus_road_eyebrow()}
            </Button>
          </div>
          <Trust />
        </div>
        <PlusScene />
      </Container>
      <div aria-hidden className="plus-horizon" />
    </section>
  );
}
