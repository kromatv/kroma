import { IconArrowBackUp, IconCalendarOff, IconGauge, type TablerIcon } from '@tabler/icons-react';
import { Container } from '#site/components/container.component';
import { m } from '#site/paraglide/messages';

const PROMISES: readonly {
  id: string;
  Icon: TablerIcon;
  title: () => string;
  body: () => string;
}[] = [
  {
    id: 'refund',
    Icon: IconArrowBackUp,
    title: m.plus_promise_refund_title,
    body: m.plus_promise_refund_body,
  },
  {
    id: 'cancel',
    Icon: IconCalendarOff,
    title: m.plus_promise_cancel_title,
    body: m.plus_promise_cancel_body,
  },
  {
    id: 'slower',
    Icon: IconGauge,
    title: m.plus_promise_slower_title,
    body: m.plus_promise_slower_body,
  },
];

/** What a buyer can count on: money back, a way out, no surprise on the bill. */
export function PlusPromises() {
  return (
    <section className="pb-16 sm:pb-24">
      <Container>
        <ul className="grid gap-10 md:grid-cols-3">
          {PROMISES.map(({ id, Icon, title, body }) => (
            <li key={id} className="plus-reveal">
              <Icon size={30} stroke={1.6} aria-hidden className="text-accent-text" />
              <h3 className="mt-5 font-display text-xl font-bold text-text">{title()}</h3>
              <p className="mt-2.5 text-pretty leading-relaxed text-muted">{body()}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
