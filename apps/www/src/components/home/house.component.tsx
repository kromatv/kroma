import { Container } from '#site/components/container.component';
import { Lead, PanelTitle, Title } from '#site/components/title.component';
import { HOUSE, WIRES } from '#site/lib/house-wires';
import { picture } from '#site/lib/pictures';
import { m } from '#site/paraglide/messages';

const SPOTS = [
  { id: 'server', left: '53.5%', top: '70.5%', label: m.home_house_server },
  { id: 'television', left: '33.3%', top: '50.4%', label: m.home_house_television },
  { id: 'tablet', left: '22.5%', top: '26%', label: m.home_house_tablet },
  { id: 'laptop', left: '52%', top: '25.5%', label: m.home_house_laptop },
  { id: 'phone', left: '87%', top: '43%', label: m.home_house_phone },
] as const;

const STEPS = [
  { id: 'install', title: m.home_step_install_title, body: m.home_step_install_body },
  { id: 'folders', title: m.home_step_folders_title, body: m.home_step_folders_body },
  { id: 'open', title: m.home_step_open_title, body: m.home_step_open_body },
] as const;

function Streams() {
  return (
    <svg
      viewBox={`0 0 ${HOUSE.width} ${HOUSE.height}`}
      aria-hidden="true"
      className="house-streams absolute inset-0 size-full"
    >
      {WIRES.map(({ id, color, path, takes }) => (
        <path
          key={id}
          d={path}
          pathLength={100}
          stroke={color}
          className="house-stream"
          style={{ animationDuration: `${takes}s` }}
        />
      ))}
    </svg>
  );
}

function Picture() {
  return (
    <div className="house-pan mt-6 overflow-x-auto overflow-y-hidden sm:mt-2">
      <div dir="ltr" className="house-set relative mx-auto">
        <img
          src={picture('house')}
          srcSet={`${picture('house-small')} 1300w, ${picture('house')} 2400w`}
          sizes="(max-width: 40rem) 138vw, min(100vw, 100rem)"
          alt={m.home_house_alt()}
          width={HOUSE.width}
          height={HOUSE.height}
          loading="lazy"
          className="size-full"
        />
        <Streams />
        {SPOTS.map(({ id, left, top, label }) => (
          <p key={id} dir="auto" className="house-label" style={{ left, top }}>
            {label()}
          </p>
        ))}
      </div>
    </div>
  );
}

/** Where the server goes, what plays from it, and the three things to do. */
export function House() {
  return (
    <section id="plateformes" className="scroll-mt-20 py-20 sm:py-28">
      <Container>
        <div className="mx-auto max-w-[46rem] text-center">
          <Title>{m.home_house_title()}</Title>
          <Lead className="mt-6 sm:text-balance sm:text-xl">{m.home_house_lead()}</Lead>
        </div>
      </Container>
      <Picture />
      <Container>
        <ol className="mt-12 grid gap-10 sm:mt-14 sm:grid-cols-3 sm:gap-12">
          {STEPS.map(({ id, title, body }) => (
            <li key={id}>
              <PanelTitle>{title()}</PanelTitle>
              <Lead className="mt-3">{body()}</Lead>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
