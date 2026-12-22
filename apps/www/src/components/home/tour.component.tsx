import dashboard from '#site/assets/screens/dashboard.webp?url';
import player from '#site/assets/screens/player.webp?url';
import profiles from '#site/assets/screens/profiles.webp?url';
import together from '#site/assets/screens/together.webp?url';
import { Container } from '#site/components/container.component';
import { Lead, Title } from '#site/components/title.component';
import { useActive } from '#site/lib/use-active.hook';
import { m } from '#site/paraglide/messages';

const STOPS = [
  {
    id: 'original',
    shot: player,
    title: m.home_tour_original_title,
    body: m.home_tour_original_body,
  },
  {
    id: 'profiles',
    shot: profiles,
    title: m.home_tour_profiles_title,
    body: m.home_tour_profiles_body,
  },
  {
    id: 'together',
    shot: together,
    title: m.home_tour_together_title,
    body: m.home_tour_together_body,
  },
  {
    id: 'watch',
    shot: dashboard,
    title: m.home_tour_dashboard_title,
    body: m.home_tour_dashboard_body,
  },
] as const;

const frame = 'w-full rounded-xl ring-1 ring-white/10';

function Shots({ active }: Readonly<{ active: number }>) {
  return (
    <div aria-hidden className="sticky top-[calc(50vh-min(22vw,20rem))] hidden self-start lg:block">
      <div className="tour-shots relative">
        {STOPS.map(({ id, shot }, at) => (
          <img
            key={id}
            src={shot}
            alt=""
            width={1600}
            height={900}
            loading="lazy"
            className={`${frame} tour-shot ${at === 0 ? '' : 'absolute inset-0'} ${at <= active ? '' : 'tour-shot-ahead'}`}
          />
        ))}
      </div>
    </div>
  );
}

/** Four things KROMA does, each with the screen it happens on. */
export function Tour() {
  const { list, active } = useActive<HTMLDivElement>();
  return (
    <section id="fonctionnalites" className="scroll-mt-20">
      <Container>
        <div className="lg:grid lg:grid-cols-[minmax(0,23rem)_1fr] lg:gap-14">
          <div ref={list}>
            {STOPS.map(({ id, shot, title, body }) => (
              <article
                key={id}
                className="flex flex-col justify-center py-12 lg:min-h-[78vh] lg:py-0"
              >
                <Title className="text-[clamp(1.9rem,3.1vw,2.75rem)]">{title()}</Title>
                <Lead className="mt-5">{body()}</Lead>
                <img
                  src={shot}
                  alt=""
                  width={1600}
                  height={900}
                  loading="lazy"
                  className={`${frame} mt-8 lg:hidden`}
                />
              </article>
            ))}
          </div>
          <Shots active={active} />
        </div>
      </Container>
    </section>
  );
}
