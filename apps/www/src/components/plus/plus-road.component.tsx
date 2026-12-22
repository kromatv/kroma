import {
  IconArrowNarrowRight,
  IconLock,
  IconTopologyStar3,
  type TablerIcon,
} from '@tabler/icons-react';
import { Container } from '#site/components/container.component';
import { BandHeading } from '#site/components/home/heading.component';
import { m } from '#site/paraglide/messages';

const STEPS: readonly { id: string; Icon: TablerIcon; title: () => string; body: () => string }[] =
  [
    {
      id: 'direct',
      Icon: IconArrowNarrowRight,
      title: m.plus_road_direct_title,
      body: m.plus_road_direct_body,
    },
    {
      id: 'relay',
      Icon: IconTopologyStar3,
      title: m.plus_road_relay_title,
      body: m.plus_road_relay_body,
    },
    {
      id: 'sealed',
      Icon: IconLock,
      title: m.plus_road_sealed_title,
      body: m.plus_road_sealed_body,
    },
  ];

export function PlusRoad() {
  return (
    <section className="py-12 sm:py-16">
      <Container>
        <div className="max-w-2xl">
          <BandHeading eyebrow={m.plus_road_eyebrow()} heading={m.plus_road_heading()} />
        </div>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {STEPS.map(({ id, Icon, title, body }) => (
            <li key={id}>
              <span className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                <Icon size={22} stroke={1.75} aria-hidden className="rtl:-scale-x-100" />
              </span>
              <h3 className="mt-5 font-display text-lg font-bold text-text">{title()}</h3>
              <p className="mt-2 text-pretty leading-relaxed text-muted">{body()}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
