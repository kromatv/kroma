import { Container } from '#site/components/container.component';
import { Panel } from '#site/components/home/panel.component';
import { Lead, PanelTitle, Title } from '#site/components/title.component';
import { picture } from '#site/lib/pictures';
import { m } from '#site/paraglide/messages';

interface SceneProps {
  name: string;
  size: readonly [width: number, height: number];
  className?: string;
}

function Scene({ name, size: [width, height], className = '' }: Readonly<SceneProps>) {
  return (
    <img
      src={picture(name)}
      alt=""
      width={width}
      height={height}
      loading="lazy"
      className={`relative w-full ${className}`.trimEnd()}
    />
  );
}

function Together() {
  return (
    <article className="panel lg:col-span-12">
      <span
        className="panel-light panel-light-wide"
        style={{ backgroundColor: '#5fbf8f' }}
        aria-hidden
      />
      <div className="relative mx-auto max-w-[44rem] p-6 pb-0 text-center sm:p-12 sm:pb-0">
        <PanelTitle className="sm:text-[2.75rem]">{m.home_tour_together_title()}</PanelTitle>
        <Lead className="mt-4">{m.home_tour_together_body()}</Lead>
      </div>
      <Scene name="together" size={[2000, 1000]} className="panel-together" />
    </article>
  );
}

function Offline() {
  return (
    <article className="panel panel-offline lg:col-span-5">
      <img
        src={picture('offline')}
        alt=""
        width={1500}
        height={917}
        loading="lazy"
        className="absolute inset-0 size-full object-cover object-[34%_50%]"
      />
      <div className="panel-shade relative mt-auto p-6 pt-24 sm:p-9 sm:pt-28">
        <PanelTitle>{m.home_offline_title()}</PanelTitle>
        <Lead className="mt-3 text-text">{m.home_offline_body()}</Lead>
      </div>
    </article>
  );
}

function Profiles() {
  return (
    <Panel
      title={m.home_tour_profiles_title()}
      body={m.home_tour_profiles_body()}
      light="#a855f7"
      className="lg:col-span-7"
    >
      <Scene name="profiles" size={[1500, 807]} className="mt-auto pt-6" />
    </Panel>
  );
}

function Continue() {
  return (
    <Panel
      title={m.home_continue_title()}
      body={m.home_screens_lead()}
      light="#4f9de0"
      className="lg:col-span-5"
    >
      <Scene name="continue" size={[1300, 636]} className="panel-close mt-auto pt-6" />
    </Panel>
  );
}

function Dashboard() {
  return (
    <Panel
      title={m.home_tour_dashboard_title()}
      body={m.home_tour_dashboard_body()}
      light="#6366f1"
      className="lg:col-span-7"
    >
      <Scene name="dashboard" size={[1600, 753]} className="mt-auto pt-6" />
    </Panel>
  );
}

/** What KROMA does for the people who live with it, one scene each. */
export function Household() {
  return (
    <section id="fonctionnalites" className="scroll-mt-20 py-20 sm:py-28">
      <Container>
        <Title className="mx-auto max-w-[14em] text-center">{m.home_household_title()}</Title>
        <div className="mt-12 grid gap-4 sm:mt-16 sm:gap-5 lg:grid-cols-12">
          <Profiles />
          <Continue />
          <Together />
          <Offline />
          <Dashboard />
        </div>
      </Container>
    </section>
  );
}
