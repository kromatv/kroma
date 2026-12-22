import { Container } from '#site/components/container.component';
import { Band } from '#site/components/plus/plus-band.component';
import { type PlusColumn, PlusColumns } from '#site/components/plus/plus-columns.component';
import { m } from '#site/paraglide/messages';

function Numbered({ children }: Readonly<{ children: string }>) {
  return (
    <p aria-hidden className="mb-6 font-display text-6xl font-extrabold leading-none">
      {children}
    </p>
  );
}

const step = (id: string, title: string, body: string): PlusColumn => ({
  id,
  title,
  body,
  mark: <Numbered>{id}</Numbered>,
});

/** How a server gets the licence, in three steps. */
export function PlusSteps({ id }: Readonly<{ id: string }>) {
  const steps = [
    step('1', m.plus_step_choose_title(), m.plus_step_choose_body()),
    step('2', m.plus_step_pay_title(), m.plus_step_pay_body()),
    step('3', m.plus_step_on_title(), m.plus_step_on_body()),
  ];
  return (
    <section id={id} className="scroll-mt-16 py-16 sm:py-24">
      <Container>
        <Band heading={m.plus_steps_heading()} />
        <PlusColumns columns={steps} />
      </Container>
    </section>
  );
}
