import { Button } from '#site/components/button.component';
import { Container } from '#site/components/container.component';
import { SpectrumHeading } from '#site/components/plus/spectrum-heading.component';
import { WheelMark } from '#site/components/wheel-mark.component';
import { m } from '#site/paraglide/messages';

/** The last word of the page, back to the plans. */
export function PlusFinale({ plansId }: Readonly<{ plansId: string }>) {
  return (
    <section className="relative overflow-hidden">
      <Container>
        <div className="relative z-10 flex flex-col items-center pb-64 pt-16 text-center sm:pt-24">
          <WheelMark size={72} spin />
          <h2 className="mt-9 max-w-3xl text-balance font-display text-5xl font-extrabold leading-none text-text sm:text-7xl">
            <SpectrumHeading text={m.plus_finale_heading()} />
          </h2>
          <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted">
            {m.plus_free_note()}
          </p>
          <Button href={`#${plansId}`} size="lg" className="mt-9">
            {m.plus_action()}
          </Button>
        </div>
      </Container>
      <div aria-hidden className="plus-horizon" />
      <p className="absolute inset-x-0 bottom-5 z-10 px-5 text-center text-xs text-dim">
        {m.plus_credit()}
      </p>
    </section>
  );
}
