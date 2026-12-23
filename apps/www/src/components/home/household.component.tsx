import { Container } from '#site/components/container.component';
import { ContinueScene } from '#site/components/continue/continue-scene.component';
import { DashboardScene } from '#site/components/dashboard/dashboard-scene.component';
import { Panel } from '#site/components/home/panel.component';
import { OfflineScene } from '#site/components/offline/offline-scene.component';
import { ProfilesScene } from '#site/components/profiles/profiles-scene.component';
import { Lead, PanelTitle, Title } from '#site/components/title.component';
import { TogetherScene } from '#site/components/together/together-scene.component';
import { m } from '#site/paraglide/messages';

function Together() {
  return (
    <article className="panel lg:col-span-12">
      <div className="relative mx-auto max-w-[44rem] p-6 pb-0 text-center sm:p-12 sm:pb-0">
        <PanelTitle className="sm:text-[2.75rem]">{m.home_tour_together_title()}</PanelTitle>
        <Lead className="mt-4">{m.home_tour_together_body()}</Lead>
      </div>
      <TogetherScene />
    </article>
  );
}

function Offline() {
  return (
    <article className="panel panel-offline lg:col-span-7">
      <OfflineScene />
      <div className="relative mt-auto p-6 sm:p-9">
        <PanelTitle>{m.home_offline_title()}</PanelTitle>
        <Lead className="mt-3">{m.home_offline_body()}</Lead>
      </div>
    </article>
  );
}

function Profiles() {
  return (
    <Panel
      title={m.home_tour_profiles_title()}
      body={m.home_tour_profiles_body()}
      className="lg:col-span-7"
    >
      <ProfilesScene />
    </Panel>
  );
}

function Continue() {
  return (
    <Panel title={m.home_continue_title()} body={m.home_screens_lead()} className="lg:col-span-5">
      <ContinueScene />
    </Panel>
  );
}

function Dashboard() {
  return (
    <Panel
      title={m.home_tour_dashboard_title()}
      body={m.home_tour_dashboard_body()}
      className="lg:col-span-5"
    >
      <DashboardScene />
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
          <Dashboard />
          <Offline />
        </div>
      </Container>
    </section>
  );
}
