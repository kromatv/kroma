import { Container } from '#site/components/container.component';
import { HouseScene } from '#site/components/house/house-scene.component';
import { Lead, PanelTitle, Title } from '#site/components/title.component';
import { m } from '#site/paraglide/messages';

const STEPS = [
  { id: 'install', title: m.home_step_install_title, body: m.home_step_install_body },
  { id: 'folders', title: m.home_step_folders_title, body: m.home_step_folders_body },
  { id: 'open', title: m.home_step_open_title, body: m.home_step_open_body },
] as const;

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
      <HouseScene />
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
