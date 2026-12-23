import { LitTop } from '#site/components/cinema/lit-top.component';
import { TopKromie } from '#site/components/kromies/top-kromie.component';
import { COLOR_OF } from '#site/lib/kromie-parts';
import { Container } from '#site/components/container.component';
import { GiveCard } from '#site/components/sponsor/give-card.component';
import { m } from '#site/paraglide/messages';

export function SponsorHero() {
  return (
    <>
      <LitTop
        title={m.sponsor_title()}
        lead={m.sponsor_intro()}
        color={COLOR_OF.thank}
        kromie={<TopKromie plays="thank" />}
      />
      <Container className="pb-8">
        <GiveCard />
      </Container>
    </>
  );
}
