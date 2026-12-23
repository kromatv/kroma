import { LitTop } from '#site/components/cinema/lit-top.component';
import { Container } from '#site/components/container.component';
import { GiveCard } from '#site/components/sponsor/give-card.component';
import { m } from '#site/paraglide/messages';

export function SponsorHero() {
  return (
    <>
      <LitTop title={m.sponsor_title()} lead={m.sponsor_intro()} kromie="love" />
      <Container className="pb-8">
        <GiveCard />
      </Container>
    </>
  );
}
