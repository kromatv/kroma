import { Container } from '#site/components/container.component';
import { Band } from '#site/components/plus/plus-band.component';
import { PlusColumns } from '#site/components/plus/plus-columns.component';
import { m } from '#site/paraglide/messages';

function numbered(number: string) {
  return (
    <p aria-hidden className="mb-6 font-display text-6xl font-extrabold leading-none">
      {number}
    </p>
  );
}

/** How a server gets the licence, in three steps. */
export function PlusSteps({ id }: Readonly<{ id: string }>) {
  const steps = [
    { id: '1', title: m.plus_step_choose_title(), body: m.plus_step_choose_body() },
    { id: '2', title: m.plus_step_pay_title(), body: m.plus_step_pay_body() },
    { id: '3', title: m.plus_step_on_title(), body: m.plus_step_on_body() },
  ];
  return (
    <section id={id} className="scroll-mt-16 py-16 sm:py-24">
      <Container>
        <Band heading={m.plus_steps_heading()} />
        <PlusColumns columns={steps.map((step) => ({ ...step, mark: numbered(step.id) }))} />
      </Container>
    </section>
  );
}
