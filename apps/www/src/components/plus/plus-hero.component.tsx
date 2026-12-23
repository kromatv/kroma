import { Button } from '#site/components/button.component';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { Container } from '#site/components/container.component';
import { PlusLockup } from '#site/components/plus/plus-lockup.component';
import { PlusPriceLine } from '#site/components/plus/plus-price-line.component';
import { PlusScene } from '#site/components/plus/plus-scene.component';
import { HeroTitle } from '#site/components/title.component';
import type { PriceList } from '#site/lib/plus-plans';
import type { Fetched } from '#site/lib/use-fetched.hook';
import { m } from '#site/paraglide/messages';

const TRUST = [
  { id: 'sealed', text: m.plus_trust_sealed },
  { id: 'refund', text: m.plus_trust_refund },
  { id: 'free', text: m.plus_trust_free },
];

function Trust() {
  return (
    <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-9 gap-y-2">
      {TRUST.map(({ id, text }) => (
        <li key={id}>{text()}</li>
      ))}
    </ul>
  );
}

export interface PlusHeroProps {
  plansId: string;
  doorId: string;
  prices: Fetched<PriceList>;
}

function Actions({ plansId, doorId }: Readonly<Omit<PlusHeroProps, 'prices'>>) {
  return (
    <div className="mt-10 flex flex-wrap justify-center gap-3">
      <Button href={`#${plansId}`} size="lg">
        {m.plus_action()}
      </Button>
      <Button href={`#${doorId}`} variant="outline" size="lg">
        {m.plus_road_eyebrow()}
      </Button>
    </div>
  );
}

export function PlusHero({ plansId, doorId, prices }: Readonly<PlusHeroProps>) {
  const { canvas, lamp, words } = useBeams();
  return (
    <section className="stage-top relative isolate overflow-hidden">
      <BeamCanvas canvas={canvas} />
      <Container>
        <div className="flex flex-col items-center pb-28 pt-16 text-center sm:pb-40 sm:pt-24 lg:pb-52">
          <div ref={words} className="flex flex-col items-center">
            <PlusLockup className="h-8 sm:h-10" />
            <HeroTitle className="mt-8 max-w-[11em]">{m.plus_title()}</HeroTitle>
            <p className="mt-7 max-w-2xl text-pretty text-lg leading-relaxed sm:text-xl">
              {m.plus_intro()}
            </p>
          </div>
          <Actions plansId={plansId} doorId={doorId} />
          <PlusPriceLine prices={prices} />
          <Trust />
        </div>
        <div className="relative">
          <span ref={lamp} className="absolute left-1/2 top-[18%]" />
          <PlusScene />
        </div>
      </Container>
    </section>
  );
}
