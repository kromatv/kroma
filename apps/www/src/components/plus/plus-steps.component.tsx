import { Container } from '#site/components/container.component';
import { Band } from '#site/components/plus/spectrum-heading.component';
import { m } from '#site/paraglide/messages';

const STEPS = [
  { id: '1', title: m.plus_step_open_title, body: m.plus_step_open_body },
  { id: '2', title: m.plus_step_choose_title, body: m.plus_step_choose_body },
  { id: '3', title: m.plus_step_watch_title, body: m.plus_step_watch_body },
];

/** How a server gets the licence, in three steps. */
export function PlusSteps({ id }: Readonly<{ id: string }>) {
  return (
    <section id={id} className="scroll-mt-16 py-16 sm:py-24">
      <Container>
        <Band eyebrow={m.plus_road_eyebrow()} heading={m.plus_steps_heading()} />
        <ol className="mt-14 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ id: number, title, body }) => (
            <li key={number} className="plus-tile plus-reveal p-7 sm:p-8">
              <span
                aria-hidden
                className="text-spectrum font-display text-6xl font-extrabold leading-none"
              >
                {number}
              </span>
              <h3 className="mt-7 font-display text-xl font-bold text-text">{title()}</h3>
              <p className="mt-2.5 text-pretty leading-relaxed text-muted">{body()}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
