import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { MachinesScene } from '#site/components/machines/machines-scene.component';
import { Lead, Title } from '#site/components/title.component';
import { shareOf } from '#site/lib/machines/plan';
import { m } from '#site/paraglide/messages';

const MACHINES = [
  { id: 'disks', label: m.home_yours_nas },
  { id: 'laptop', label: m.home_yours_laptop },
  { id: 'small', label: m.home_yours_pc },
] as const;

function Machines() {
  return (
    <div dir="ltr" className="yours-machines relative mx-auto max-w-[84rem]">
      <MachinesScene />
      {MACHINES.map(({ id, label }) => (
        <p
          key={id}
          dir="auto"
          className="house-label"
          style={{ left: `${shareOf(id)}%`, top: '88%' }}
        >
          {label()}
        </p>
      ))}
    </div>
  );
}

/** Whose machine it is, under the three it may be. */
export function Yours() {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <Title className="mx-auto max-w-[14em] text-center">{m.home_yours_title()}</Title>
      </Container>
      <Machines />
      <Container>
        <p className="lit mx-auto max-w-[52rem] text-pretty text-center font-display text-[clamp(1.5rem,2.9vw,2.4rem)] font-bold leading-[1.22] tracking-[-0.02em]">
          {m.home_yours_body()}
        </p>
        <Lead className="mx-auto mt-10 max-w-[40rem] text-center text-base">
          {m.home_yours_stats()}{' '}
          <L to="/stats" className="font-semibold text-text underline-offset-4 hover:underline">
            {m.home_yours_stats_link()}
          </L>
        </Lead>
      </Container>
    </section>
  );
}
